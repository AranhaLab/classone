import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Play, Pause, RotateCcw, Timer } from 'lucide-react';

const TOTAL_SECONDS = 120; // 2 minutes

const CountdownTimer = () => {
  const [seconds, setSeconds] = useState(TOTAL_SECONDS);
  const [running, setRunning] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (running && seconds > 0) {
      intervalRef.current = setInterval(() => {
        setSeconds(prev => {
          if (prev <= 1) {
            setRunning(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running, seconds]);

  const toggle = useCallback(() => {
    if (seconds === 0) return;
    setRunning(prev => !prev);
  }, [seconds]);

  const reset = useCallback(() => {
    setRunning(false);
    setSeconds(TOTAL_SECONDS);
  }, []);

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const progress = (seconds / TOTAL_SECONDS) * 100;
  const isLow = seconds <= 30;
  const isExpired = seconds === 0;

  return (
    <div className={`rounded-xl border p-4 transition-colors ${
      isExpired
        ? 'border-destructive/50 bg-destructive/10'
        : isLow
        ? 'border-team-4/50 bg-team-4/5'
        : 'border-primary/30 bg-primary/5'
    }`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Timer className={`w-4 h-4 ${isExpired ? 'text-destructive' : isLow ? 'text-team-4' : 'text-primary'}`} />
          <span className="font-display text-xs text-muted-foreground uppercase tracking-wider">
            Cronômetro
          </span>
        </div>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={toggle}
            className="h-7 w-7 p-0"
            disabled={isExpired}
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={reset}
            className="h-7 w-7 p-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Time display */}
      <div className="text-center mb-3">
        <span className={`font-display text-3xl font-bold tabular-nums ${
          isExpired ? 'text-destructive' : isLow ? 'text-team-4 animate-pulse' : 'text-foreground'
        }`}>
          {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
        </span>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-1000 ${
            isExpired ? 'bg-destructive' : isLow ? 'bg-team-4' : 'bg-primary'
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>

      {isExpired && (
        <p className="text-center text-xs text-destructive font-display mt-2 animate-pulse">
          Tempo esgotado!
        </p>
      )}
    </div>
  );
};

export default CountdownTimer;
