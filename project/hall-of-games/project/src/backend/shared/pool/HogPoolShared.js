// Lädt die gemeinsame Pooltechnik genau einmal, bevor Varianten starten.
require('server/shared/pool/physics/pool-geometry.js');
require('server/shared/pool/physics/pool-physics-core.js');
require('server/shared/pool/domain/PoolBoardState.js');
require('server/shared/pool/domain/PoolShotRules.js');
require('server/shared/pool/domain/PoolComputer.js');
require('server/shared/pool/domain/PoolComputerQueue.js');
require('server/shared/pool/ui/HogPoolOverlay.js');
require('server/shared/pool/ui/HogPoolTurnFlow.js');
require('server/shared/pool/ui/HogPoolEvents.js');
require('server/shared/pool/ui/HogPoolLobby.js');
