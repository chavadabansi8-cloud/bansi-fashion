import { useState, useRef } from 'react';
import { RefreshCw } from 'lucide-react';

const THRESHOLD = 68;
const MAX_PULL = 110;

const PullToRefresh = ({ onRefresh, children }) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef(null);
  const pullingRef = useRef(false);

  const handleTouchStart = (e) => {
    if (refreshing) return;
    if (window.scrollY <= 2 && e.touches?.length === 1) {
      startYRef.current = e.touches[0].clientY;
      pullingRef.current = true;
    } else {
      startYRef.current = null;
      pullingRef.current = false;
    }
  };

  const handleTouchMove = (e) => {
    if (!pullingRef.current || startYRef.current === null || refreshing) return;
    if (window.scrollY > 2) {
      pullingRef.current = false;
      setPullDistance(0);
      return;
    }
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 0) {
      setPullDistance(Math.min(MAX_PULL, delta * 0.55));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = async () => {
    if (!pullingRef.current) return;
    pullingRef.current = false;
    startYRef.current = null;

    if (pullDistance >= THRESHOLD && onRefresh) {
      setRefreshing(true);
      setPullDistance(52);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{ position: 'relative' }}
    >
      {(pullDistance > 6 || refreshing) && (
        <div
          style={{
            height: `${pullDistance}px`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.45rem',
            overflow: 'hidden',
            color: '#4338ca',
            fontSize: '0.8rem',
            fontWeight: 800,
            transition: pullingRef.current ? 'none' : 'height 0.2s ease'
          }}
        >
          <RefreshCw
            size={16}
            className={refreshing ? 'spin' : ''}
            style={{
              transform: refreshing ? undefined : `rotate(${Math.min(360, pullDistance * 4)}deg)`
            }}
          />
          <span>
            {refreshing
              ? 'Refreshing...'
              : pullDistance >= THRESHOLD
                ? 'Release to refresh'
                : 'Pull down to refresh'}
          </span>
        </div>
      )}
      {children}
    </div>
  );
};

export default PullToRefresh;
