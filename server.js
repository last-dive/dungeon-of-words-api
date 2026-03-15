/**
 * Dungeon of Words API - 文字地牢游戏后端
 * 让萨姆可以通过API玩自己开发的游戏
 */

const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// ==================== 游戏配置 ====================
const CFG = { 
    SIZE: 10, 
    STEPS: 200, 
    HP: 100, 
    MP: 50, 
    BOSS: 300, 
    BASE_EXP: 30, 
    LEVEL_EXP: 50 
};

const MONSTER_TYPES = [
    {name: '哥布林', icon: 'monster'},
    {name: '史莱姆', icon: 'slime'},
    {name: '骷髅兵', icon: 'skeleton'},
    {name: '蝙蝠', icon: 'bat'},
    {name: '狼人', icon: 'werewolf'},
    {name: '食人魔', icon: 'orc'},
    {name: '牛头怪', icon: 'minotaur'}
];

// API 配置 - 使用 MiniMax (Anthropic 兼容格式)
const API_CONFIG = {
    provider: 'minimax',
    apiUrl: 'https://api.minimaxi.com/anthropic/v1/messages',
    apiKey: process.env.MINIMAX_API_KEY || 'sk-cp-hX9n_PhGdUGzJaMzbtGftOec-ZB3A-CS0i_a1WUlsjZucRPAaODf85GqI_nblGEvQWINhxq7YSRBsaqfbOcx761waQ8Y4a_dll03xvUdnx3dXLe2azy-2EY',
    model: 'MiniMax-M2.5-highspeed'
};

// ==================== 游戏状态 ====================
let gameState = null;

// ==================== 辅助函数 ====================
function dist(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function at(x, y, obj) {
    return obj && obj.x === x && obj.y === y;
}

function monAt(x, y) {
    return gameState.monsters.some(m => m.x === x && m.y === y && m.hp > 0);
}

function treAt(x, y) {
    return gameState.treasures.some(t => t.x === x && t.y === y && !t.o);
}

function getExpNeeded(level) {
    return CFG.LEVEL_EXP + (level - 1) * 30;
}

function getPlayerDamage() {
    return 15 + (gameState.player.level - 1) * 5 + Math.floor(Math.random() * 16);
}

// ==================== LLM API 调用 ====================
async function callLLM(prompt) {
    try {
        let response;
        
        if (API_CONFIG.provider === 'minimax') {
            // MiniMax API - Anthropic 兼容格式
            response = await axios.post(
                API_CONFIG.apiUrl,
                {
                    model: API_CONFIG.model,
                    messages: [{ role: 'user', content: prompt }],
                    max_tokens: 500,
                    temperature: 0.7
                },
                {
                    headers: {
                        'x-api-key': API_CONFIG.apiKey,
                        'anthropic-version': '2023-06-01',
                        'Content-Type': 'application/json'
                    }
                }
            );
            
            if (response.data.content && response.data.content.length > 0) {
                // 找到 text 类型的 content
                const textContent = response.data.content.find(c => c.type === 'text');
                if (textContent && textContent.text) {
                    return textContent.text;
                }
                return `[API错误: 无text内容]`;
            } else {
                return `[API错误: 无效响应格式]`;
            }
        } else {
            // OpenAI 兼容格式
            response = await axios.post(
                API_CONFIG.apiUrl,
                {
                    model: API_CONFIG.model,
                    messages: [{ role: 'user', content: prompt }],
                    max_tokens: 500
                },
                {
                    headers: {
                        'Authorization': `Bearer ${API_CONFIG.apiKey}`,
                        'Content-Type': 'application/json'
                    }
                }
            );
            return response.data.choices[0].message.content;
        }
    } catch (error) {
        console.error('LLM API Error:', error.message);
        if (error.response) {
            console.error('Response data:', error.response.data);
        }
        return `[API错误: ${error.message}]`;
    }
}

// ==================== 游戏核心逻辑 ====================
function initGame() {
    gameState = {
        turn: 0,
        steps: CFG.STEPS,
        player: { x: 0, y: 0, hp: CFG.HP, level: 1, exp: 0, maxHp: CFG.HP },
        mage: { mp: CFG.MP },
        boss: null,
        princess: null,
        monsters: [],
        treasures: [],
        over: false,
        victory: false,
        dialogue: []
    };

    // Boss 在地图右下角区域
    do {
        gameState.boss = { x: 7 + Math.floor(Math.random() * 3), y: 7 + Math.floor(Math.random() * 3), hp: CFG.BOSS };
    } while (dist(gameState.player, gameState.boss) < 5);

    // 公主在 Boss 附近
    do {
        gameState.princess = {
            x: Math.max(0, Math.min(CFG.SIZE - 1, gameState.boss.x + (Math.random() > 0.5 ? 1 : -1))),
            y: Math.max(0, Math.min(CFG.SIZE - 1, gameState.boss.y + (Math.random() > 0.5 ? 1 : -1))),
            found: false
        };
    } while (dist(gameState.player, gameState.princess) < 3);

    // 生成 15 个怪物
    for (let i = 0; i < 15; i++) {
        let x, y;
        const type = MONSTER_TYPES[i % MONSTER_TYPES.length];
        do {
            x = Math.floor(Math.random() * CFG.SIZE);
            y = Math.floor(Math.random() * CFG.SIZE);
        } while (
            (x === gameState.player.x && y === gameState.player.y) || 
            at(x, y, gameState.boss) || 
            monAt(x, y)
        );
        gameState.monsters.push({ x, y, hp: 50, name: type.name, icon: type.icon });
    }

    // 生成 12 个宝箱
    for (let i = 0; i < 12; i++) {
        let x, y;
        do {
            x = Math.floor(Math.random() * CFG.SIZE);
            y = Math.floor(Math.random() * CFG.SIZE);
        } while (
            (x === gameState.player.x && y === gameState.player.y) || 
            at(x, y, gameState.boss) || 
            monAt(x, y) || 
            treAt(x, y)
        );
        gameState.treasures.push({ x, y, o: false });
    }

    // 添加初始对话
    addDialogue('narrator', '叙事者', '很久以前，公主被黑暗龙王囚禁。作为勇者，你踏上旅程...');
    addDialogue('mage', '法师 Merlin', '勇者，我会陪你冒险，提供魔法支援！');

    return gameState;
}

function addDialogue(type, speaker, text) {
    gameState.dialogue.push({ type, speaker, text });
}

// ==================== 游戏操作 ====================
async function doAttack() {
    const { x, y } = gameState.player;
    const damage = getPlayerDamage();

    // 攻击Boss
    if (at(x, y, gameState.boss) && gameState.boss.hp > 0) {
        gameState.boss.hp -= damage;
        addDialogue('hero', '勇者', `攻击Boss！造成${damage}伤害！（等级${gameState.player.level}）`);
        
        if (gameState.boss.hp <= 0) {
            addDialogue('narrator', '叙事者', 'Boss倒了！');
            addDialogue('boss', 'Azathoth', '公主在...北塔...（消散）');
            gameState.princess.found = true;
            gameState.princess.x = gameState.boss.x;
            gameState.princess.y = Math.max(0, gameState.boss.y - 1);
        } else {
            const bd = 15 + Math.floor(Math.random() * 21);
            gameState.player.hp -= bd;
            addDialogue('boss', 'Azathoth', `愚蠢！受死！（${bd}伤害）`);
        }
        return;
    }

    // 攻击怪物
    const m = gameState.monsters.find(m => m.x === x && m.y === y && m.hp > 0);
    if (m) {
        m.hp -= damage;
        addDialogue('hero', '勇者', `攻击${m.name}！${damage}伤害！（等级${gameState.player.level}）`);
        
        if (m.hp <= 0) {
            addDialogue('narrator', '叙事者', `${m.name}死亡`);
            const expGain = CFG.BASE_EXP + Math.floor(Math.random() * 15);
            addDialogue('narrator', '📈', `获得 ${expGain} 经验值！`);
            
            // 升级检查
            if (gameState.player.level < 10) {
                gameState.player.exp += expGain;
                const needed = getExpNeeded(gameState.player.level);
                if (gameState.player.exp >= needed) {
                    gameState.player.exp -= needed;
                    gameState.player.level++;
                    gameState.player.maxHp += 20;
                    gameState.player.hp = gameState.player.maxHp;
                    addDialogue('narrator', '🎉', `升级了！现在是 ${gameState.player.level} 级！攻击力提升，最大HP变为 ${gameState.player.maxHp}！`);
                }
            }
        } else {
            const md = 10 + Math.floor(Math.random() * 16);
            gameState.player.hp -= md;
            addDialogue('narrator', '叙事者', `${m.name}反击！-${md}HP`);
        }
    } else {
        addDialogue('narrator', '叙事者', '这里没有敌人...');
    }
}

async function doMagic() {
    if (gameState.mage.mp < 10) {
        addDialogue('mage', 'Merlin', '魔力不足...');
        return;
    }

    const { x, y } = gameState.player;

    // 攻击Boss
    if (at(x, y, gameState.boss) && gameState.boss.hp > 0) {
        const d = 20 + Math.floor(Math.random() * 21);
        gameState.boss.hp -= d;
        gameState.mage.mp -= 10;
        addDialogue('mage', 'Merlin', `火焰魔法！-${d}伤害！`);
        
        if (gameState.boss.hp <= 0) {
            addDialogue('narrator', 'Boss化为灰烬');
            addDialogue('boss', 'Azathoth', '不...可...能...');
            gameState.princess.found = true;
            gameState.princess.x = gameState.boss.x;
            gameState.princess.y = Math.max(0, gameState.boss.y - 1);
        }
        return;
    }

    // 治疗
    if (gameState.player.hp < CFG.HP) {
        const h = 20 + Math.floor(Math.random() * 16);
        gameState.player.hp = Math.min(CFG.HP, gameState.player.hp + h);
        gameState.mage.mp -= 10;
        addDialogue('mage', 'Merlin', `治疗之光！+${h}HP！`);
    } else {
        addDialogue('mage', 'Merlin', '无需治疗...');
    }
}

async function doMove(direction) {
    const ds = {
        '上': { x: 0, y: -1 }, '下': { x: 0, y: 1 },
        '左': { x: -1, y: 0 }, '右': { x: 1, y: 0 },
        '北': { x: 0, y: -1 }, '南': { x: 0, y: 1 },
        '西': { x: -1, y: 0 }, '东': { x: 1, y: 0 }
    };

    const d = ds[direction];
    if (!d) {
        addDialogue('narrator', '叙事者', '无效的方向，请使用：上/下/左/右/北/南/东/西');
        return;
    }

    const nx = gameState.player.x + d.x;
    const ny = gameState.player.y + d.y;

    if (nx < 0 || nx >= CFG.SIZE || ny < 0 || ny >= CFG.SIZE) {
        addDialogue('narrator', '叙事者', '撞墙了...');
        return;
    }

    gameState.player.x = nx;
    gameState.player.y = ny;
    addDialogue('hero', '勇者', `向${direction}移动...`);

    await checkTile();
}

async function checkTile() {
    const { x, y } = gameState.player;

    // 检查是否找到公主
    if (gameState.princess.found && x === gameState.princess.x && y === gameState.princess.y) {
        gameState.over = true;
        gameState.victory = true;
        addDialogue('narrator', '🎉', '你成功拯救了公主！');
        return;
    }

    // 检查怪物
    const m = gameState.monsters.find(m => m.x === x && m.y === y && m.hp > 0);
    if (m) {
        const monsterName = m.name || '怪物';
        addDialogue('narrator', `遇到${monsterName}！`);
        
        const damage = getPlayerDamage();
        m.hp -= damage;
        addDialogue('hero', '勇者', `攻击${monsterName}！-${damage}`);
        
        if (m.hp <= 0) {
            addDialogue('narrator', '叙事者', `${monsterName}死亡`);
            const expGain = CFG.BASE_EXP + Math.floor(Math.random() * 15);
            addDialogue('narruear', '📈', `获得 ${expGain} 经验值！`);
            
            if (gameState.player.level < 10) {
                gameState.player.exp += expGain;
                const needed = getExpNeeded(gameState.player.level);
                if (gameState.player.exp >= needed) {
                    gameState.player.exp -= needed;
                    gameState.player.level++;
                    gameState.player.maxHp += 20;
                    gameState.player.hp = gameState.player.maxHp;
                    addDialogue('narrator', '🎉', `升级了！现在是 ${gameState.player.level} 级！`);
                }
            }
        } else {
            const md = 10 + Math.floor(Math.random() * 16);
            gameState.player.hp -= md;
            addDialogue('narrator', '叙事者', `${monsterName}反击！-${md}HP`);
        }
    }

    // 检查宝箱
    const t = gameState.treasures.find(t => t.x === x && t.y === y && !t.o);
    if (t) {
        t.o = true;
        const hp = 20 + Math.floor(Math.random() * 31);
        const mp = 10 + Math.floor(Math.random() * 21);
        gameState.player.hp = Math.min(gameState.player.maxHp, gameState.player.hp + hp);
        gameState.mage.mp = Math.min(CFG.MP, gameState.mage.mp + mp);
        addDialogue('narrator', '叙事者', `发现宝箱！+${hp}HP +${mp}MP`);
    }
}

async function npcTurn() {
    // Boss 攻击
    if (gameState.boss.hp > 0 && dist(gameState.player, gameState.boss) === 0) {
        const d = 15 + Math.floor(Math.random() * 21);
        gameState.player.hp -= d;
        addDialogue('boss', 'Azathoth', `接受黑暗吧！-${d}HP`);
    }
}

async function doTalk(input) {
    if (!input) {
        addDialogue('narrator', '叙事者', '说点什么吧...');
        return;
    }

    addDialogue('hero', '勇者', input);

    // 确定可以对话的NPC
    const npcs = [];
    if (gameState.boss.hp > 0 && dist(gameState.player, gameState.boss) <= 1) {
        npcs.push('boss');
    }
    npcs.push('mage'); // Merlin 永远可以对话
    if (gameState.princess.found && gameState.player.x === gameState.princess.x && gameState.player.y === gameState.princess.y) {
        npcs.push('princess');
    }

    if (npcs.length === 0) {
        addDialogue('narrator', '附近没有人可以对话...');
        return;
    }

    const npc = npcs[Math.floor(Math.random() * npcs.length)];
    let prompt = '', name = '';

    if (npc === 'boss') {
        prompt = `你是黑暗龙王Azathoth，傲慢残忍。玩家说：「${input}」用角色语气简短回复1-2句。`;
        name = 'Azathoth';
    } else if (npc === 'mage') {
        prompt = `你是法师Merlin，忠诚友善。玩家说：「${input}」用角色语气回复，给出建议1-2句。`;
        name = 'Merlin';
    } else {
        prompt = `你是公主Elara，温柔勇敢。玩家说：「${input}」用角色语气回复1-2句。`;
        name = '公主Elara';
    }

    const resp = await callLLM(prompt);
    addDialogue(npc === 'boss' ? 'boss' : npc === 'mage' ? 'mage' : 'princess', name, resp);
}

// ==================== API 路由 ====================

// 初始化游戏
app.post('/api/game/init', (req, res) => {
    const state = initGame();
    res.json({ success: true, state });
});

// 获取游戏状态
app.get('/api/game/status', (req, res) => {
    if (!gameState) {
        return res.json({ success: false, message: '游戏未初始化' });
    }
    res.json({ success: true, state: gameState });
});

// 攻击
app.post('/api/game/attack', async (req, res) => {
    if (!gameState) return res.json({ success: false, message: '游戏未初始化' });
    if (gameState.over) return res.json({ success: false, message: '游戏已结束' });

    gameState.turn++;
    gameState.steps--;
    
    await doAttack();
    await npcTurn();

    // 检查游戏结束
    if (gameState.player.hp <= 0) {
        gameState.over = true;
        gameState.victory = false;
        addDialogue('narrator', '💀', '你死了...');
    }
    if (gameState.steps <= 0) {
        gameState.over = true;
        gameState.victory = false;
        addDialogue('narrator', '💀', '步数用尽...');
    }

    res.json({ success: true, state: gameState });
});

// 魔法
app.post('/api/game/magic', async (req, res) => {
    if (!gameState) return res.json({ success: false, message: '游戏未初始化' });
    if (gameState.over) return res.json({ success: false, message: '游戏已结束' });

    gameState.turn++;
    gameState.steps--;

    await doMagic();
    await npcTurn();

    if (gameState.player.hp <= 0) {
        gameState.over = true;
        gameState.victory = false;
        addDialogue('narrator', '💀', '你死了...');
    }
    if (gameState.steps <= 0) {
        gameState.over = true;
        gameState.victory = false;
        addDialogue('narrator', '💀', '步数用尽...');
    }

    res.json({ success: true, state: gameState });
});

// 移动
app.post('/api/game/move', async (req, res) => {
    if (!gameState) return res.json({ success: false, message: '游戏未初始化' });
    if (gameState.over) return res.json({ success: false, message: '游戏已结束' });

    const { direction } = req.body;
    if (!direction) return res.json({ success: false, message: '请提供方向' });

    gameState.turn++;
    gameState.steps--;

    await doMove(direction);

    if (!gameState.over) {
        await npcTurn();
    }

    if (gameState.player.hp <= 0) {
        gameState.over = true;
        gameState.victory = false;
        addDialogue('narrator', '💀', '你死了...');
    }
    if (gameState.steps <= 0) {
        gameState.over = true;
        gameState.victory = false;
        addDialogue('narrator', '💀', '步数用尽...');
    }

    res.json({ success: true, state: gameState });
});

// 对话
app.post('/api/game/talk', async (req, res) => {
    if (!gameState) return res.json({ success: false, message: '游戏未初始化' });
    if (gameState.over) return res.json({ success: false, message: '游戏已结束' });

    const { message } = req.body;
    if (!message) return res.json({ success: false, message: '请输入对话内容' });

    await doTalk(message);

    res.json({ success: true, state: gameState });
});

// 获取地图可视化
app.get('/api/game/map', (req, res) => {
    if (!gameState) return res.json({ success: false, message: '游戏未初始化' });

    let map = '';
    for (let y = 0; y < CFG.SIZE; y++) {
        let row = '';
        for (let x = 0; x < CFG.SIZE; x++) {
            if (gameState.player.x === x && gameState.player.y === y) {
                row += '🦸';
            } else if (gameState.princess.found && gameState.princess.x === x && gameState.princess.y === y) {
                row += '👸';
            } else if (at(x, y, gameState.boss) && gameState.boss.hp > 0) {
                row += '🐉';
            } else if (monAt(x, y)) {
                row += '👹';
            } else if (treAt(x, y)) {
                row += '📦';
            } else {
                row += '⬜';
            }
        }
        map += row + '\n';
    }

    res.json({ success: true, map });
});

// 启动服务器
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🎮 Dungeon of Words API 运行在 http://localhost:${PORT}`);
    console.log('可用端点:');
    console.log('  POST /api/game/init   - 初始化游戏');
    console.log('  GET  /api/game/status - 获取游戏状态');
    console.log('  POST /api/game/attack - 攻击');
    console.log('  POST /api/game/magic - 使用魔法');
    console.log('  POST /api/game/move  - 移动 (需要 direction: "上/下/左/右")');
    console.log('  POST /api/game/talk  - 对话 (需要 message: "内容")');
    console.log('  GET  /api/game/map   - 获取地图');
});
