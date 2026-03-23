# ♠ High Card Game — Full Project Documentation

## Overview

A **real-time 2-player card game** where two players join a shared room and take turns drawing cards from a standard 52-card deck. The **winner** is the first player to draw the **Ace of Hearts**. If neither player draws it and the deck empties, the game ends with no winner. All game results are persisted to MongoDB Atlas and real-time state is managed through Redis + BullMQ queues.

---

## Architecture

```mermaid
flowchart LR
    Browser1 -->|WebSocket| Backend
    Browser2 -->|WebSocket| Backend
    Backend -->|Game State| Redis[(Redis/Upstash)]
    Backend -->|Job Queue| BullMQ
    BullMQ -->|Workers| Backend
    Backend -->|Persist Results| MongoDB[(MongoDB Atlas)]
```

---

## Tech Stack

### Backend
| Tech | Version | Purpose |
|---|---|---|
| Node.js + TypeScript | TS 5.x | Runtime + type safety |
| Express | ^5.2 | HTTP server (health check endpoint) |
| Socket.io | ^4.8 | Real-time bidirectional WebSocket communication |
| ioredis | ^5.10 | Redis client for game state storage |
| BullMQ | ^5.71 | Job queue for turn processing & timers |
| Mongoose | ^9.3 | MongoDB ODM for persisting game history |
| dotenv | ^17 | Environment variable loading |
| ts-node-dev | ^2.0 | Dev server with TypeScript hot reload |

### Frontend
| Tech | Version | Purpose |
|---|---|---|
| Next.js | 16.2.0 | React framework (App Router) |
| React | 19.2 | UI library |
| socket.io-client | ^4.8 | WebSocket connection to backend |
| TypeScript | ^5 | Type safety |
| TailwindCSS | ^4 | Styling utility classes |

---

## 🚀 Commands

### Backend

```bash
# Navigate to backend
cd card-game/backend

# Install dependencies (run once)
npm install

# Start development server (hot reload)
npm run dev
# ✅ Server runs on http://localhost:5000

# Format code with Prettier
npm run format

# Check formatting (CI usage)
npm run format:check
```



### Frontend

```bash
# Navigate to frontend
cd card-game/frontend

# Install dependencies (run once)
npm install

# Start development server
npm run dev
# ✅ App runs at http://localhost:3000

# Production build
npm run build

# Start production server
npm start

# Lint code
npm run lint
```

---

## Environment Variables

### [backend/.env](file:///c:/Users/DELL/Downloads/card-game/backend/.env)
```env
PORT=5000                    # Port the Express+Socket.io server listens on
MONGODB_URI=<atlas_uri>      # MongoDB Atlas connection string
REDIS_URL=<upstash_uri>      # Redis (Upstash) TLS connection string
```

### [frontend/.env](file:///c:/Users/DELL/Downloads/card-game/frontend/.env)
```env
NEXT_PUBLIC_BACKEND_URL="http://localhost:5000"   # Backend URL for socket connection
```

---

---

# Backend — File-by-File

## [src/app.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/app.ts) — Main Entry Point

**What it does:** Bootstraps the entire backend. Sets up Express, creates the HTTP server, attaches Socket.io, registers all Socket event handlers, connects to MongoDB, and wires up the BullMQ worker listeners.

**Key responsibilities:**
- **`socketRooms` Map** — tracks which `roomId` each `socket.id` is in, so we know which room to clean up on disconnect
- **`join-game` event** — reconciles stale Redis sessions (players whose sockets dropped but Redis still has them), creates a fresh game if the room is empty, adds the joining player, and fires `game-start` once 2 players are present
- **`draw-card` event** — adds a `play-turn` job to the BullMQ `game-queue` (keeps turn logic off the socket thread)
- **`disconnect` event** — saves a partial game if moves were made, removes the player, clears the room, notifies the remaining player
- **[scheduleTurnTimer()](file:///c:/Users/DELL/Downloads/card-game/backend/src/app.ts#46-64)** — adds a `turn-timeout` job to `turnTimerQueue` with a **15-second delay**; if the active player hasn't moved within 15s, the timer worker auto-draws for them
- **`gameWorker.on('completed')`** — receives results from the game worker and emits `card-drawn`, `turn-changed`, `winner`, or `not-your-turn` to the correct sockets

---

## [src/config/redis.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/config/redis.ts) — Redis Client

**What it does:** Creates and exports a single `ioredis` Redis client instance.

- Uses `REDIS_URL` from env if present (Upstash TLS URL for production/cloud)
- Falls back to `localhost:6379` for local Redis
- Sets `maxRetriesPerRequest: null` (required by BullMQ)

---

## [src/models/Game.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/models/Game.ts) — MongoDB Game Model

**What it does:** Defines the Mongoose schema + model for saving finished (or abandoned) games.

**Schema fields:**
| Field | Type | Description |
|---|---|---|
| `roomId` | String | The shared room ID |
| `players` | [String] | Array of player names |
| `winner` | String | Winning player name (or null if no winner) |
| `moves` | Array | Each move: `{ player, card: { suit, value } }` |
| `occurrences` | Object | Per-player card frequency map |
| `createdAt/updatedAt` | Date | Auto-added by `timestamps: true` |

---

## [src/models/Player.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/models/Player.ts) — MongoDB Player Model

**What it does:** Defines the Mongoose schema + model for tracking player lifetime stats.

**Schema fields:**
| Field | Type | Description |
|---|---|---|
| `username` | String (unique) | Player's name |
| `gamesPlayed` | Number | Total games played |
| `wins` | Number | Total wins |

> Stats are upserted (created or updated) automatically when a game ends.

---

## [src/queue/game.queue.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/queue/game.queue.ts) — BullMQ Queues

**What it does:** Creates and exports two BullMQ `Queue` instances backed by Redis.

| Queue | Name | Purpose |
|---|---|---|
| `gameQueue` | `game-queue` | Queues `play-turn` jobs when players draw cards |
| `turnTimerQueue` | `turn-timer` | Queues `turn-timeout` jobs with a 15s delay |

---

## [src/queue/game.worker.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/queue/game.worker.ts) — Game Worker

**What it does:** The BullMQ `Worker` that processes every `play-turn` job from `game-queue`. This is where the core game logic runs.

**Flow per job:**
1. Gets the players list and current turn from Redis
2. Validates it's the requesting socket's turn — returns `{ error: 'Not your turn' }` otherwise
3. Calls [drawCard()](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#34-45) to pop a card from the deck
4. If deck is empty → saves game with no winner, clears room
5. Records the move (updates occurrence map + move history in Redis)
6. **Win check:** if card is `A of hearts` → saves game with winner, clears room
7. Otherwise → switches turn and returns `{ card, player, nextTurn }`

---

## [src/queue/turn-timer.worker.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/queue/turn-timer.worker.ts) — Turn Timer Worker

**What it does:** Processes `turn-timeout` jobs from `turnTimerQueue`. Implements the **15-second auto-draw** timer.

**Flow:**
1. Reads `moveCountAtStart` from the job (snapshot of move count when the timer was scheduled)
2. Fetches current moves from Redis
3. If move count has changed (meaning the player drew a card), the job exits — the timer was "cancelled" naturally
4. If count matches → still the same turn, automatically adds a `play-turn` job to `gameQueue` to draw for the idle player

---

## [src/services/game.service.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts) — Game Service (Redis Layer)

**What it does:** All functions that read/write Redis game state. Uses the key prefix pattern `game:{roomId}:*`.

| Function | Redis Key | What it does |
|---|---|---|
| [createGame(roomId)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#6-13) | `deck`, `turn`, `players` | Creates shuffled 52-card deck, sets turn=0, empty players |
| [addPlayer(roomId, player)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#14-28) | `players` | Appends player; returns `null` if room already has 2 |
| [getPlayers(roomId)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#29-33) | `players` | Returns current player list |
| [drawCard(roomId)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#34-45) | `deck` | Pops the last card from the deck array; returns `null` if empty |
| [getTurn(roomId)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#46-49) | `turn` | Returns current turn index (0 or 1) |
| [switchTurn(roomId)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#50-57) | `turn` | Flips turn between 0 and 1 |
| [removePlayer(roomId, socketId)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#58-68) | `players` | Filters out the player by socket ID |
| [clearRoom(roomId)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#69-76) | all `game:{roomId}:*` | Deletes all Redis keys for a room |
| [clearAllRooms()](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#77-84) | all `game:*` | Nukes all game state (called on server startup) |
| [recordMove(roomId, socketId, card)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#85-102) | `moves`, `occurrence:{socketId}` | Appends move history; increments card occurrence count |
| [getMoves(roomId)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/game.service.ts#103-107) | `moves` | Returns full move history array |

> All Redis keys have a **24-hour TTL** (`EX 86400`) to prevent stale data.

---

## [src/services/persistence.service.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/persistence.service.ts) — Persistence Service

**What it does:** Saves completed game data from Redis into MongoDB.

**[saveGameResults(roomId, players, winnerId, moves)](file:///c:/Users/DELL/Downloads/card-game/backend/src/services/persistence.service.ts#7-48):**
1. Reads each player's occurrence map from Redis
2. Creates a `GameModel` document with room, player names, winner name, moves array, occurrence data
3. For each player, upserts a `PlayerModel` record — increments `gamesPlayed` by 1, and `wins` by 1 for the winner
4. Throws on failure (logged as `CRITICAL`)

---

## [src/utils/deck.ts](file:///c:/Users/DELL/Downloads/card-game/backend/src/utils/deck.ts) — Deck Utilities

**What it does:** Pure utility module for creating and shuffling a card deck.

- **[Card](file:///c:/Users/DELL/Downloads/card-game/backend/src/utils/deck.ts#5-9) interface** — `{ suit: 'hearts'|'diamonds'|'clubs'|'spades', value: '2'–'A' }`
- **[createDeck()](file:///c:/Users/DELL/Downloads/card-game/backend/src/utils/deck.ts#13-22)** — generates all 52 cards (4 suits × 13 values)
- **[shuffleDeck(deck)](file:///c:/Users/DELL/Downloads/card-game/backend/src/utils/deck.ts#23-26)** — Fisher-Yates approximation (`sort(() => Math.random() - 0.5)`)

---

---

---

# Frontend — File-by-File

## [app/layout.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/app/layout.tsx) — Root Layout

Sets up the HTML shell with `Geist` and `Geist_Mono` fonts from Google Fonts. Applies global CSS. All pages are rendered inside this layout.

---

## [app/page.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/app/page.tsx) — Home Page (Route: `/`)

**What it does:** The single page of the app. Acts as a router between the two game states:

- If `roomId` is `null` → shows the `<Join />` component
- Once joined (2 players) → shows the `<Game />` component with `roomId` and `initialPlayers`

State:
- `roomId` — set when the user successfully joins a room with 2 players
- `initialPlayers` — snapshot of player list at join time, passed to `<Game />`

---

## [app/globals.css](file:///c:/Users/DELL/Downloads/card-game/frontend/app/globals.css) — Global Styles

Contains all CSS for the game UI: layout classes (`join-container`, `game-container`, `players-row`), card display, history log, winner overlay, toast notifications, and responsive adjustments.

---

## [components/Join.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/components/Join.tsx) — Join Screen

**What it does:** The lobby/pre-game UI where a player enters their name and a room ID to join.

**Flow:**
1. Player types username + roomId and clicks **Join Room**
2. Emits `join-game` via Socket.io
3. Listens for `players` — once there are 2 players, calls `onJoin(roomId, players)` to transition to the game screen
4. Listens for `room-full` — shows an error if the room is at capacity
5. Shows "Waiting for opponent..." while only 1 player is in the room

---

## [components/Game.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/components/Game.tsx) — Game Screen

**What it does:** The main game UI. Uses the [useGameSocket](file:///c:/Users/DELL/Downloads/card-game/frontend/hooks/useGameSocket.ts#7-80) hook for all Socket.io state.

**Renders:**
- Room title + status bar (whose turn it is / game over / opponent disconnected)
- Two `<PlayerPanel />` components side-by-side with a VS divider
- `<HistoryLog />` — scrolling move history
- `<Winner />` overlay — shown when `winner` is set
- `<Disconnect />` banner — shown when opponent leaves mid-game
- Toast notification — temporary messages like "It's not your turn!"

---

## [components/game/PlayerPanel.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/components/game/PlayerPanel.tsx) — Player Panel

Displays a single player's panel with their name, active turn indicator (via `<TurnBadge />`), their most recently drawn card (via `<CardDisplay />`), and the Draw Card button. The button is only enabled when it's the local player's turn and the game is active.

---

## [components/game/CardDisplay.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/components/game/CardDisplay.tsx) — Card Display

Renders a playing card visually — shows `value` + `suit` symbol. Cards are red for Hearts/Diamonds, black for Clubs/Spades.

---

## [components/game/TurnBadge.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/components/game/TurnBadge.tsx) — Turn Badge

Small indicator badge showing "Your Turn" or "Opponent's Turn" based on `isActive`.

---

## [components/game/HistoryLog.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/components/game/HistoryLog.tsx) — History Log

Renders a scrollable list of all past moves — who drew which card. Highlights moves by the local player differently from the opponent's moves.

---

## [components/game/Winner.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/components/game/Winner.tsx) — Winner Overlay

Full-screen overlay displayed when a winner is determined. Shows whether the local player won or lost, and displays the winning card (the Ace of Hearts).

---

## [components/game/Disconnect.tsx](file:///c:/Users/DELL/Downloads/card-game/frontend/components/game/Disconnect.tsx) — Disconnect Banner

Simple banner UI shown when the opponent disconnects mid-game.

---

## [hooks/useGameSocket.ts](file:///c:/Users/DELL/Downloads/card-game/frontend/hooks/useGameSocket.ts) — Game Socket Hook

**What it does:** The central state management hook for the game. Listens to all Socket.io events and exposes clean state + actions to `<Game />`.

**Socket events listened:**
| Event | Handler |
|---|---|
| [connect](file:///c:/Users/DELL/Downloads/card-game/backend/src/app.ts#192-197) | Updates local socket ID (`myId`) |
| `players` | Updates player list |
| `game-start` | Resets current turn to 0 |
| `card-drawn` | Updates `playerCards` + appends to `history` |
| `turn-changed` | Updates `currentTurn` |
| `winner` | Sets `winner` state |
| `not-your-turn` | Shows a toast message |
| `opponent-left` | Sets `opponentLeft` flag + shows toast |

**Exposed values:**
- `players`, `currentTurn`, `playerCards`, `history` — game state  
- `winner`, `winnerCard`, `opponentLeft` — end state
- `toast` — transient notification message
- `myId` — local socket ID (used to determine "is it my turn?")
- `handleDraw()` — emits `draw-card` event to backend
- `isMyTurn` — boolean derived from `players[currentTurn].id === myId`

---

## [lib/socket.ts](file:///c:/Users/DELL/Downloads/card-game/frontend/lib/socket.ts) — Socket Instance

Creates and exports the single `socket.io-client` instance connected to `NEXT_PUBLIC_BACKEND_URL`. Shared across all components to avoid multiple connections.

---

## [types/game.ts](file:///c:/Users/DELL/Downloads/card-game/frontend/types/game.ts) — TypeScript Types

Shared type definitions used across components and hooks:
- [PlayerType](file:///c:/Users/DELL/Downloads/card-game/frontend/types/game.ts#1-5) — `{ id: string, name: string }`
- [CardType](file:///c:/Users/DELL/Downloads/card-game/frontend/types/game.ts#6-10) — `{ value: string, suit: string }`
- [DrawEvent](file:///c:/Users/DELL/Downloads/card-game/frontend/types/game.ts#11-15) — `{ player: string, card: CardType }`
- `SUIT_SYMBOL` — map of suit names to unicode symbols (♥ ♦ ♣ ♠)
- `RED_SUITS` — Set of red suit names for color styling

---

---

## Socket Events Reference

| Direction | Event | Payload | Description |
|---|---|---|---|
| Client → Server | `join-game` | `{ roomId, username }` | Join a game room |
| Client → Server | `draw-card` | `roomId` | Request to draw a card |
| Server → Client | `players` | `PlayerType[]` | Current player list |
| Server → Client | `game-start` | — | Both players joined, game begins |
| Server → Client | `card-drawn` | `{ player, card }` | A card was drawn |
| Server → Client | `turn-changed` | `number` (0 or 1) | Turn switched to new player |
| Server → Client | `winner` | `string` (socketId) | Game over, winner announced |
| Server → Client | `not-your-turn` | — | Player tried to draw out of turn |
| Server → Client | `room-full` | — | Room already has 2 players |
| Server → Client | `opponent-left` | — | Other player disconnected |

---

## Game Flow Summary

```
1. Player A opens browser → enters name + room ID → Join Room
2. Player B opens browser → enters name + SAME room ID → Join Room
3. Server detects 2 players → emits game-start
4. Player A draws a card → card-drawn + turn-changed emitted
5. Player B draws a card → card-drawn + turn-changed emitted
6. ... repeat until Ace of Hearts is drawn ...
7. Winner drawn → winner emitted → game saved to MongoDB → room cleared
   OR
   Player disconnects mid-game → partial game saved → opponent-left emitted
   OR
   A player is idle for 15s → server auto-draws for them (turn timer)
   OR
   Deck runs out → game saved with no winner → room cleared
```
