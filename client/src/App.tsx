import { useEffect } from 'react';
import { useGame } from './context/GameContext';
import { End } from './screens/End';
import { Game } from './screens/Game';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';

export default function App() {
  const { room, endResult, error, clearError } = useGame();

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(clearError, 4000);
    return () => clearTimeout(t);
  }, [error, clearError]);

  let screen;
  if (!room) {
    screen = <Home />;
  } else if (room.status === 'lobby') {
    screen = <Lobby room={room} selfId={room.selfId} />;
  } else if (room.status === 'finished' && endResult) {
    screen = <End room={room} result={endResult} />;
  } else if (room.game) {
    screen = <Game room={room} />;
  } else {
    screen = <Home />;
  }

  return (
    <>
      {screen}
      {error && (
        <div className="animate-pop fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-red-700 bg-red-950/95 px-4 py-2 text-sm text-red-100 shadow-xl">
          {error}
        </div>
      )}
    </>
  );
}
