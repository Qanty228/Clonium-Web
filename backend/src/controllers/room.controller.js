const router = require("express").Router();
const RoomService = require('../services/room.service');

router.post('/create',(req,res)=>{
    let mapName = req.body.mapName;
    let playersNumber = req.body.playersNumber;
    let side = req.body.side;
    let roomID = RoomService.createRoom(mapName,playersNumber,side);
    res.json({
        status:200,
        success:true,
        roomID:roomID,
        board: {
            room: RoomService.rooms.find(r => r.roomID === roomID)
        }
    });
})

router.post('/join',(req,res)=>{
    let roomID = req.body.roomID;
    let room = RoomService.joinRoom(req.body.roomID);
    if(room){
        res.json({
            status:200,
            success:true,
            board:room
        });
    }else{
        res.status(404).json({
            status:404,
            success:false,
            message:'Room not found'
        })
    }
    
})
router.post('/getConnectedPlayers',(req,res)=>{
    let roomID = req.body.roomID;
    let nb = RoomService.getConnectedPlayers(roomID);
    if(nb){
        res.json({
            status:200,
            success:true,
            result:nb
        });
    }else{
        res.status(404).json({
            status:404,
            success:false,
            message:'Room not found'
        })
    }
    
})

router.post('/poll', (req, res) => {
    let roomID = req.body.roomID;
    let lastUpdateId = req.body.lastUpdateId || -1;
    let room = RoomService.rooms.find(r => r.roomID === roomID);
    if (!room) {
        return res.status(404).json({
            status: 404,
            success: false,
            message: 'Room not found'
        });
    }
    
    let updates = [];
    if (room.pollUpdates) {
        updates = room.pollUpdates.filter(u => u.id > lastUpdateId);
    }
    
    res.json({
        status: 200,
        success: true,
        updates: updates,
        currentUpdateId: room.pollUpdates ? room.pollUpdates.length : 0
    });
});

router.post('/message', (req, res) => {
    let roomID = req.body.roomID;
    let message = req.body.message;
    let player = req.body.player;
    let room = RoomService.rooms.find(r => r.roomID === roomID);
    
    if (!room) {
        return res.status(404).json({
            status: 404,
            success: false,
            message: 'Room not found'
        });
    }
    
    if (!room.pollUpdates) {
        room.pollUpdates = [];
    }
    
    let updateId = room.pollUpdates.length + 1;
    room.pollUpdates.push({
        id: updateId,
        type: 'message',
        player: player,
        message: message,
        timestamp: Date.now()
    });
    
    res.json({
        status: 200,
        success: true
    });
});

router.post('/move', (req, res) => {
    let roomID = req.body.roomID;
    let player = req.body.player;
    let x = req.body.x;
    let y = req.body.y;
    let room = RoomService.rooms.find(r => r.roomID === roomID);
    
    if (!room) {
        return res.status(404).json({
            status: 404,
            success: false,
            message: 'Room not found'
        });
    }
    
    if (!room.pollUpdates) {
        room.pollUpdates = [];
    }
    
    let updateId = room.pollUpdates.length + 1;
    room.pollUpdates.push({
        id: updateId,
        type: 'move',
        player: player,
        x: x,
        y: y,
        timestamp: Date.now()
    });
    
    console.log("In room "+roomID+", Player N°"+player+" played("+x+","+y+")")
    
    res.json({
        status: 200,
        success: true
    });
});

router.post('/synchronize', (req, res) => {
    let roomID = req.body.roomID;
    let serialBoard = req.body.serialBoard;
    let lastPlayed = req.body.lastPlayed;
    let room = RoomService.rooms.find(r => r.roomID === roomID);
    
    if (room) {
        RoomService.updateBoardState(roomID, serialBoard, lastPlayed);
        
        if (!room.pollUpdates) {
            room.pollUpdates = [];
        }
        
        let updateId = room.pollUpdates.length + 1;
        room.pollUpdates.push({
            id: updateId,
            type: 'synchronize',
            serialBoard: serialBoard,
            lastPlayed: lastPlayed,
            timestamp: Date.now()
        });
    }
    
    res.json({
        status: 200,
        success: true
    });
});

router.post('/player-status', (req, res) => {
    let roomID = req.body.roomID;
    let playerNumber = req.body.playerNumber;
    let action = req.body.action;
    let room = RoomService.rooms.find(r => r.roomID === roomID);
    
    if (!room) {
        return res.status(404).json({
            status: 404,
            success: false,
            message: 'Room not found'
        });
    }
    
    if (!room.pollUpdates) {
        room.pollUpdates = [];
    }
    
    let updateId = room.pollUpdates.length + 1;
    let joined = action === 'join';
    
    room.pollUpdates.push({
        id: updateId,
        type: 'player_status',
        playerNumber: playerNumber,
        joined: joined,
        timestamp: Date.now()
    });
    
    console.log(`Player ${playerNumber} ${joined ? 'joined' : 'left'} room ${roomID}`);
    
    res.json({
        status: 200,
        success: true
    });
});

module.exports = router;