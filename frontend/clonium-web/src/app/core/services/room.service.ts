import {Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {environment} from '../../../environments/environment';
import {Board, MapTemplateName} from '../../shared/models/board.model';

import {Player} from '../../shared/models/player.model';
import {Cell} from '../../shared/models/cell.model';
import {Subject} from 'rxjs';
import {Message} from '../../shared/models/message.model';
import {GameState} from '../../shared/models/game-state.model';
import {nextGameState} from '../../shared/utils/utilFunctions';

/**
 * @description
 * This service is responsible for synchronizing and configuring an online game room.
 * Communication with the backend server is done using an HTTP API for all operations.
 *
 * @author
 * Rafaa Seddik
 */
@Injectable({
  providedIn: 'root'
})
export class RoomService {

  /**
   * The current roomID
   */
  roomID: string;
  /**
   * The current player number
   */
  currentPlayerNumber: number = 0;

  /**
   * Polling interval in milliseconds
   */
  private pollInterval = 500;
  private lastUpdateId = -1;
  private pollingActive = false;

  /**
   * These RxJS subject are used to notify the board.component if a player has joined/unjoined the current room
   * these subjects
   *    - emit 'true' if the corresponding player joined the room
   *    - emit 'false' if the corresponding player unjoined the room
   */
  playerOneJoined: Subject<boolean> = new Subject<boolean>();
  playerTwoJoined: Subject<boolean> = new Subject<boolean>();
  playerThreeJoined: Subject<boolean> = new Subject<boolean>();
  playerFourJoined: Subject<boolean> = new Subject<boolean>();

  /**
   * This RxJS subject is used to notify the board.component if another player has made a move
   * a move is characterised by :
   *    - the player : who made the mode
   *    - the coordinates of the clicked cell (x,y)
   */
  move: Subject<{ player: Player, x: number, y: number }> = new Subject<{ player: Player, x: number, y: number }>();

  /**
   * This RxJS subject is used to notify the board.component if another player sent a message
   */
  receiveMessage: Subject<Message> = new Subject<Message>();

  constructor(private http: HttpClient) {
  }

  /**
   * Start polling for room updates
   */
  private startPolling() {
    if (this.pollingActive) {
      return;
    }
    this.pollingActive = true;
    this.pollUpdates();
  }

  /**
   * Stop polling for room updates
   */
  private stopPolling() {
    this.pollingActive = false;
  }

  /**
   * Poll for room updates
   */
  private pollUpdates() {
    if (!this.pollingActive || !this.roomID) {
      return;
    }

    const body = {
      roomID: this.roomID,
      lastUpdateId: this.lastUpdateId
    };

    this.http.post(environment.API_URL + 'room/poll', body).subscribe(responseJSON => {
      if (responseJSON['success']) {
        const updates = responseJSON['updates'];
        this.lastUpdateId = responseJSON['currentUpdateId'];

        updates.forEach((update: any) => {
          this.handleUpdate(update);
        });

        setTimeout(() => this.pollUpdates(), this.pollInterval);
      } else {
        setTimeout(() => this.pollUpdates(), this.pollInterval);
      }
    }, error => {
      setTimeout(() => this.pollUpdates(), this.pollInterval);
    });
  }

  /**
   * Handle a single update from the server
   */
  private handleUpdate(update: any) {
    switch (update.type) {
      case 'player_status':
        this.handlePlayerStatus(update.playerNumber, update.joined);
        break;
      case 'move':
        this.handleMove(update.player, update.x, update.y);
        break;
      case 'message':
        this.handleMessage(update.message, update.player);
        break;
      case 'synchronize':
        // Board synchronization is handled elsewhere
        break;
    }
  }

  /**
   * Handle player status update
   */
  private handlePlayerStatus(playerNumber: number, joined: boolean) {
    switch (playerNumber) {
      case 1:
        this.playerOneJoined.next(joined);
        break;
      case 2:
        this.playerTwoJoined.next(joined);
        break;
      case 3:
        this.playerThreeJoined.next(joined);
        break;
      case 4:
        this.playerFourJoined.next(joined);
        break;
    }
  }

  /**
   * Handle move update
   */
  private handleMove(player: number, x: number, y: number) {
    this.move.next({player, x, y});
  }

  /**
   * Handle message update
   */
  private handleMessage(message: string, player: number) {
    this.receiveMessage.next(new Message(player, message));
  }

  /**
   * @description
   * This method is used to contact the backend server to request the creation of a new online room
   * The backend server will respond with the newly created roomID : the room's unique identifier
   *
   * After joining the room, the persistSession() method will be called
   * @author
   * Rafaa Seddik
   *
   * @param mapName
   * The map template name, the game currently supports 3 templates : rect1, rect2, rect3
   * @param playersNumber
   * The number of player in the board, the game supports from 2 up to 4 players
   * @param side
   * The game is a square matrix, side is the matrix dimension (example : if side=3 => the board is a 3x3 matrix)
   *
   * @returns ASYNC
   * The newly created board
   */
  async createRoom(mapName: MapTemplateName, playersNumber: number, side: number): Promise<Board> {
    return new Promise<Board>(((resolve, reject) => {
      let body = {
        mapName: mapName,
        playersNumber: playersNumber,
        side: side
      };
      this.http.post(environment.API_URL + 'room/create', body).subscribe(responseJSON => {
        if (responseJSON['success']) {
          this.roomID = responseJSON['roomID'];
          this.currentPlayerNumber = 1;
          this.persistSession();
          
          // Notify that player 1 joined
          this.sendPlayerStatus(1, 'join');
          
          // Start polling for updates
          this.startPolling();
          
          resolve(responseJSON['board']['room'] as Board);
        } else {
          reject();
        }
      }, error => {
        reject(error);
      });
    }));
  }

  /**
   * @description
   * This webservice requests the backend to have access to an online room by its roomID,
   * if there is still an available place in the room, the backend will respond with :
   *    - The Map Template Name : the game currently supports 3 templates : rect1, rect2, rect3
   *    - The Map number of players
   *    - The Map side: The game is a square matrix, side is the matrix dimension (example : if side=3 => the board is a 3x3 matrix)
   *    - The player number given to the current player
   *
   * After joining the room, the persistSession() method will be called
   *
   * @author
   * Rafaa Seddik
   *
   * @param roomID
   * The room id to join

   * @returns ASYNC
   *    - mapName: the game currently supports 3 templates : rect1, rect2, rect3
   *    - playersNumber: The number of player in the board, the game supports from 2 up to 4 players
   *    - currentPlayer: The current player number
   *    - side: The game is a square matrix, side is the matrix dimension (example : if side=3 => the board is a 3x3 matrix)
   *
   */
  async joinRoom(roomID: string): Promise<{ mapName: MapTemplateName, playersNumber: number, currentPlayer: Player, side: number }> {
    return new Promise(((resolve, reject) => {
      const body = {
        roomID: roomID
      };
      this.http.post(environment.API_URL + 'room/join', body).subscribe(responseJSON => {
        if (responseJSON['success']) {
          this.currentPlayerNumber = responseJSON['board']['currentPlayerNumber'];
          this.roomID = roomID;
          this.persistSession();
          let currentPlayer: Player;
          switch (responseJSON['board']['currentPlayerNumber']) {
            case 1:
              currentPlayer = Player.PLAYER_1;
              break;
            case 2:
              currentPlayer = Player.PLAYER_2;
              break;
            case 3:
              currentPlayer = Player.PLAYER_3;
              break;
            case 4:
              currentPlayer = Player.PLAYER_4;
              break;
            default:
              currentPlayer = Player.PLAYER_2;
          }
          
          // Notify that current player joined
          this.sendPlayerStatus(this.currentPlayerNumber, 'join');
          
          // Start polling for updates
          this.startPolling();
          
          resolve(
            {
              mapName: responseJSON['board'].room.board,
              playersNumber: responseJSON['board'].room.playersNumber,
              currentPlayer: currentPlayer,
              side: responseJSON['board'].room.side
            });
        } else {
          reject();
        }

      }, error => {
        reject(error);
      });
    }));
  }

  /**
   * Send player status (join/leave) to the server
   */
  private sendPlayerStatus(playerNumber: number, action: 'join' | 'leave') {
    const body = {
      roomID: this.roomID,
      playerNumber: playerNumber,
      action: action
    };
    this.http.post(environment.API_URL + 'room/player-status', body).subscribe();
  }

  /**
   * @deprecated
   * TODO : Remove from codebase
   *
   * @description
   * Gets the number of connected players in a room
   *
   * @author
   * Rafaa Seddik
   *
   * @param roomID
   */
  getConnectedPlayers(roomID: string): Promise<number> {
    return new Promise<number>(((resolve, reject) => {
      const body = {
        roomID: roomID
      };
      this.http.post(environment.API_URL + 'room/getConnectedPlayers', body).subscribe(responseJSON => {
        resolve(responseJSON['result']);
      }, error => {
        reject();
      });
    }));
  }

  /**
   * @description
   * Send a message to the room
   *
   * @author
   * Rafaa Seddik
   *
   * @param message
   * The message content
   * @param player
   * The sender player number
   */
  sendMessage(message: string, player: Player) {
    let playerNumber = 1;
    switch (player) {
      case Player.PLAYER_1:
        playerNumber = 1;
        break;
      case Player.PLAYER_2:
        playerNumber = 2;
        break;
      case Player.PLAYER_3:
        playerNumber = 3;
        break;
      case Player.PLAYER_4:
        playerNumber = 4;
        break;
    }
    
    const body = {
      roomID: this.roomID,
      message: message,
      player: playerNumber
    };
    this.http.post(environment.API_URL + 'room/message', body).subscribe();
  }

  /**
   * @description
   * Broadcast the last played move in the room namespace to synchronize with the other players
   *
   * @author
   * Rafaa Seddik
   *
   * @param player
   * the player's number
   * @param cell
   * the played cell object
   */
  emitMove(player: Player, cell: Cell): Promise<boolean> {
    return new Promise(((resolve, reject) => {
      let playerNumber = 1;
      switch (player) {
        case Player.PLAYER_1:
          playerNumber = 1;
          break;
        case Player.PLAYER_2:
          playerNumber = 2;
          break;
        case Player.PLAYER_3:
          playerNumber = 3;
          break;
        case Player.PLAYER_4:
          playerNumber = 4;
          break;
      }
      if (this.roomID) {
        const body = {
          roomID: this.roomID,
          player: playerNumber,
          x: cell.x,
          y: cell.y
        };
        this.http.post(environment.API_URL + 'room/move', body).subscribe(() => {
          resolve(true);
        }, error => {
          reject(error);
        });
      }
    }));

  }

  /**
   * @description
   *
   * @author
   * Rafaa Seddik
   * @param serialBoard
   * @param lastPlayed
   */
  sendSerialBoard(serialBoard: string, lastPlayed: number) {
    const body = {
      roomID: this.roomID,
      serialBoard: serialBoard,
      lastPlayed: lastPlayed
    };
    this.http.post(environment.API_URL + 'room/synchronize', body).subscribe();
  }

  /**
   * @description
   * Stores the current SocketID and the current roomID in the browser's localstorage
   *
   * @author
   * Rafaa Seddik
   */
  persistSession() {
    localStorage.setItem('clonium-session', JSON.stringify({socketID: null, roomID: this.roomID}));
  }

  /**
   * @description
   * Deletes the session data from the browser's localstorage
   *
   * @author
   * Rafaa Seddik
   */
  removeSession() {
    localStorage.removeItem('clonium-session');
  }

  /**
   * @description
   * Checks if the is a stored session in the browser's localstorage
   *
   * @author
   * Rafaa Seddik
   */
  getStoredSession(): boolean {
    return localStorage.getItem('clonium-session') != undefined;
  }
}
