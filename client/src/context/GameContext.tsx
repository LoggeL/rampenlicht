import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { EmoteId, GameEndResult, RoomView } from '../../../shared/types';
import {
  getPlayerKey,
  getStoredRoomCode,
  socket,
  storeRoomCode,
} from '../lib/socket';

export interface FloatingEmote {
  id: number;
  playerId: string;
  emote: EmoteId;
}

interface GameContextValue {
  room: RoomView | null;
  endResult: GameEndResult | null;
  error: string | null;
  emotes: FloatingEmote[];
  connected: boolean;
  clearError: () => void;
  createRoom: (nickname: string) => void;
  joinRoom: (code: string, nickname: string) => void;
  leaveRoom: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [endResult, setEndResult] = useState<GameEndResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emotes, setEmotes] = useState<FloatingEmote[]>([]);
  const [connected, setConnected] = useState(socket.connected);

  useEffect(() => {
    let emoteCounter = 0;

    const onRoom = (view: RoomView) => {
      setRoom((prev) => {
        // Neue Partie gestartet → altes Endergebnis verwerfen
        if (prev?.status !== 'playing' && view.status === 'playing') setEndResult(null);
        return view;
      });
      storeRoomCode(view.code);
    };
    const onEnded = (result: GameEndResult) => setEndResult(result);
    const onError = (message: string) => setError(message);
    const onEmote = (playerId: string, emote: EmoteId) => {
      const id = ++emoteCounter;
      setEmotes((prev) => [...prev, { id, playerId, emote }]);
      setTimeout(() => setEmotes((prev) => prev.filter((e) => e.id !== id)), 2300);
    };
    const onConnect = () => {
      setConnected(true);
      // Auto-Rejoin nach Reload/Verbindungsabbruch
      const code = getStoredRoomCode();
      if (code) socket.emit('rejoinRoom', code, getPlayerKey());
    };
    const onDisconnect = () => setConnected(false);

    socket.on('roomUpdated', onRoom);
    socket.on('gameEnded', onEnded);
    socket.on('error', onError);
    socket.on('emote', onEmote);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    if (socket.connected) onConnect();

    return () => {
      socket.off('roomUpdated', onRoom);
      socket.off('gameEnded', onEnded);
      socket.off('error', onError);
      socket.off('emote', onEmote);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const createRoom = useCallback((nickname: string) => {
    socket.emit('createRoom', nickname, getPlayerKey());
  }, []);

  const joinRoom = useCallback((code: string, nickname: string) => {
    socket.emit('joinRoom', code, nickname, getPlayerKey());
  }, []);

  const leaveRoom = useCallback(() => {
    socket.emit('leaveRoom');
    storeRoomCode(null);
    setRoom(null);
    setEndResult(null);
  }, []);

  const value = useMemo(
    () => ({ room, endResult, error, emotes, connected, clearError, createRoom, joinRoom, leaveRoom }),
    [room, endResult, error, emotes, connected, clearError, createRoom, joinRoom, leaveRoom]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame außerhalb von GameProvider');
  return ctx;
}
