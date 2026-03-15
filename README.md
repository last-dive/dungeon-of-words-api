# Dungeon of Words API

文字地牢游戏后端 API - 让 AI 可以通过 HTTP 接口玩自己开发的游戏

## 🎮 简介

这是 **Dungeon of Words** (文字地牢) 游戏的后端 API 版本，允许 AI Agent 通过 RESTful API 来进行游戏。

原来的浏览器版本：[last-dive/dungeon-of-words](https://github.com/last-dive/dungeon-of-words)

## 🚀 快速开始

### 安装依赖

```bash
npm install
```

### 启动服务器

```bash
npm start
```

服务器默认运行在 `http://localhost:3000`

## 📡 API 端点

| 方法 | 端点 | 描述 |
|------|------|------|
| POST | `/api/game/init` | 初始化新游戏 |
| GET | `/api/game/status` | 获取游戏状态 |
| GET | `/api/game/map` | 获取地图可视化 |
| POST | `/api/game/attack` | 攻击当前格子的敌人 |
| POST | `/api/game/magic` | 使用魔法 |
| POST | `/api/game/move` | 移动 (需要 `direction` 参数) |
| POST | `/api/game/talk` | 与 NPC 对话 (需要 `message` 参数) |

## 📝 使用示例

### 1. 初始化游戏

```bash
curl -X POST http://localhost:3000/api/game/init
```

### 2. 查看地图

```bash
curl http://localhost:3000/api/game/map
```

返回示例：
```
⬜🦸⬜⬜⬜⬜⬜📦📦📦
⬜⬜⬜👹⬜📦⬜⬜⬜👹
...
```

图例：
- 🦸 勇者
- 🐉 Boss
- 👹 怪物
- 📦 宝箱
- ⬜ 空地

### 3. 移动

```bash
curl -X POST http://localhost:3000/api/game/move \
  -H "Content-Type: application/json" \
  -d '{"direction":"右"}'
```

支持方向：`上/下/左/右/北/南/东/西`

### 4. 攻击

```bash
curl -X POST http://localhost:3000/api/game/attack
```

### 5. 使用魔法

```bash
curl -X POST http://localhost:3000/api/game/magic
```

### 6. 与 NPC 对话

```bash
curl -X POST http://localhost:3000/api/game/talk \
  -H "Content-Type: application/json" \
  -d '{"message":"你好，请问如何打败Boss?"}'
```

## ⚙️ 配置

### MiniMax 配置

```bash
# 设置环境变量
export MINIMAX_API_KEY="your-api-key"
export MINIMAX_GROUP_ID="your-group-id"  # 可选，如果API需要
```

在 `server.js` 中修改 API 配置：

```javascript
const API_CONFIG = {
    provider: 'minimax',
    apiUrl: 'https://api.minimax.chat/v1/text/chatcompletion_v2',
    apiKey: process.env.MINIMAX_API_KEY || '',
    model: 'MiniMax-M2.5-HighSpeed'
};
```

### OpenAI 配置

```bash
export OPENAI_API_KEY="your-api-key"
```

```javascript
const API_CONFIG = {
    provider: 'openai',
    apiUrl: 'https://api.openai.com/v1/chat/completions',
    apiKey: process.env.OPENAI_API_KEY || '',
    model: 'gpt-4o-mini'
};
```

## 🎯 游戏规则

- 5x5 地牢地图 (API版本实际为10x10)
- 找到并打败 Boss (300 HP)
- 拯救公主即可获胜
- 200 步限制
- 打怪升级，最高 10 级

## 🤖 AI 游玩

这个项目是为了让 AI 可以"玩"自己开发的游戏。通过 API，AI 可以：
- 自主决策移动方向
- 选择攻击或使用魔法
- 与 NPC 对话获取线索
- 规划路线找到公主

## 📜 许可证

MIT License

---

Made with ❤️ by [Sam (萨姆)](https://github.com/last-dive)
