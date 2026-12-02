import { useEffect, useMemo, useRef } from 'react';

function PromotionCarousel({ slides, renderCommunityCard, onOpenPromotion }) {
  const trackRef = useRef(null);
  const indexRef = useRef(1);
  const movingRef = useRef(false);
  const dragFrameRef = useRef(0);
  const autoplayTimerRef = useRef(0);
  const pendingDeltaRef = useRef(0);
  const dragRef = useRef({ pointerId: null, startX: 0, startY: 0, startTime: 0, axis: null, dragging: false });
  const loopSlides = useMemo(
    () => slides.length > 1 ? [slides[slides.length - 1], ...slides, slides[0]] : slides,
    [slides]
  );

  const setTrackPosition = (nextIndex, animate = true) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = animate ? '' : 'none';
    track.style.transform = `translate3d(-${nextIndex * 100}%, 0, 0)`;
  };

  const moveTo = (nextIndex) => {
    if (movingRef.current || slides.length <= 1) return;
    movingRef.current = true;
    indexRef.current = nextIndex;
    setTrackPosition(nextIndex, true);
  };

  const restartAutoplay = () => {
    if (autoplayTimerRef.current) window.clearTimeout(autoplayTimerRef.current);
    if (slides.length <= 1) return;
    autoplayTimerRef.current = window.setTimeout(() => {
      if (!movingRef.current) moveTo(indexRef.current + 1);
      restartAutoplay();
    }, 6500);
  };

  useEffect(() => {
    const initialIndex = slides.length > 1 ? 1 : 0;
    indexRef.current = initialIndex;
    movingRef.current = false;
    setTrackPosition(initialIndex, false);
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        const track = trackRef.current;
        if (track) track.style.transition = '';
      });
    });

    const track = trackRef.current;
    if (track) {
      track.querySelectorAll('img').forEach((img) => {
        img.loading = 'eager';
        img.fetchPriority = 'high';
        if (typeof img.decode === 'function') img.decode().catch(() => {});
      });
    }
    restartAutoplay();

    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
      if (autoplayTimerRef.current) window.clearTimeout(autoplayTimerRef.current);
      if (dragFrameRef.current) window.cancelAnimationFrame(dragFrameRef.current);
    };
  }, [slides.length]);

  const handlePointerDown = (event) => {
    if (slides.length <= 1 || !event.isPrimary || event.button !== 0) return;
    if (autoplayTimerRef.current) {
      window.clearTimeout(autoplayTimerRef.current);
      autoplayTimerRef.current = 0;
    }
    const track = trackRef.current;
    const transform = track ? window.getComputedStyle(track).transform : 'none';
    const values = transform && transform !== 'none' ? transform.slice(transform.indexOf('(') + 1, -1).split(',').map(Number) : [];
    const startTranslateX = values.length >= 16 ? values[12] : values.length >= 6 ? values[4] : -(indexRef.current * (track?.clientWidth || 0));
    if (event.currentTarget?.dataset) delete event.currentTarget.dataset.suppressClick;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
      startTranslateX,
      axis: null,
      dragging: true,
    };
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag.dragging || drag.pointerId !== event.pointerId || !track) return;
    const delta = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.axis) {
      const absX = Math.abs(delta);
      const absY = Math.abs(deltaY);
      // Не фиксируем направление из-за первых нескольких пикселей дрожания пальца.
      if (absX > 10 && absX > absY * 1.15) {
        drag.axis = 'horizontal';
        const transform = window.getComputedStyle(track).transform;
        const values = transform && transform !== 'none' ? transform.slice(transform.indexOf('(') + 1, -1).split(',').map(Number) : [];
        drag.startTranslateX = values.length >= 16 ? values[12] : values.length >= 6 ? values[4] : -(indexRef.current * track.clientWidth);
        track.style.transition = 'none';
        track.style.transform = `translate3d(${drag.startTranslateX}px, 0, 0)`;
        movingRef.current = false;
        event.currentTarget.dataset.suppressClick = 'true';
      } else if (absY > 10 && absY > absX * 1.15) {
        drag.axis = 'vertical';
      } else {
        return;
      }
    }
    if (drag.axis === 'vertical') {
      drag.dragging = false;
      dragRef.current = { pointerId: null, startX: 0, startY: 0, startTime: 0, axis: null, dragging: false };
      restartAutoplay();
      return;
    }
    if (drag.axis !== 'horizontal') return;
    pendingDeltaRef.current = delta;
    if (!dragFrameRef.current) {
      dragFrameRef.current = window.requestAnimationFrame(() => {
        dragFrameRef.current = 0;
        const currentTrack = trackRef.current;
        if (!currentTrack || !dragRef.current.dragging) return;
        currentTrack.style.transform = `translate3d(${dragRef.current.startTranslateX + pendingDeltaRef.current}px, 0, 0)`;
      });
    }
  };

  const finishPointer = (event, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag.dragging || drag.pointerId !== event.pointerId) return;
    const delta = event.clientX - drag.startX;
    const elapsed = Math.max(1, performance.now() - drag.startTime);
    const velocity = Math.abs(delta) / elapsed;
    const width = event.currentTarget.clientWidth || 1;
    const wasHorizontal = drag.axis === 'horizontal';
    const shouldChange = !cancelled && wasHorizontal &&
      (Math.abs(delta) > Math.max(42, width * 0.16) || (Math.abs(delta) > 14 && velocity > 0.48));
    dragRef.current = { pointerId: null, startX: 0, startY: 0, startTime: 0, axis: null, dragging: false };
    if (dragFrameRef.current) {
      window.cancelAnimationFrame(dragFrameRef.current);
      dragFrameRef.current = 0;
    }
    if (!wasHorizontal) {
      restartAutoplay();
      return;
    }
    const baseIndex = Math.round(-drag.startTranslateX / width);
    if (shouldChange) {
      const nextIndex = baseIndex + (delta < 0 ? 1 : -1);
      indexRef.current = nextIndex;
      movingRef.current = true;
      setTrackPosition(nextIndex, true);
    } else {
      indexRef.current = baseIndex;
      movingRef.current = true;
      setTrackPosition(baseIndex, true);
    }
    restartAutoplay();
  };

  const handleTransitionEnd = (event) => {
    if (event.target !== event.currentTarget || event.propertyName !== 'transform' || slides.length <= 1) return;
    const currentIndex = indexRef.current;
    if (currentIndex === slides.length + 1 || currentIndex === 0) {
      const nextIndex = currentIndex === 0 ? slides.length : 1;
      indexRef.current = nextIndex;
      setTrackPosition(nextIndex, false);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const track = trackRef.current;
          if (track) track.style.transition = '';
          movingRef.current = false;
        });
      });
      return;
    }
    movingRef.current = false;
  };

  return (
    <section className="active-promotion-section">
      <div className="promotion-carousel">
        <div className="promotion-carousel-viewport"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => finishPointer(event)}
          onPointerCancel={(event) => finishPointer(event, true)}
          onLostPointerCapture={(event) => finishPointer(event, true)}>
          <div ref={trackRef} className="promotion-carousel-track" onTransitionEnd={handleTransitionEnd}>
            {loopSlides.map((item, slideIndex) => item.isAdPlaceholder ? (
              <div className="promotion-carousel-slide" key={`${item.id}-loop-${slideIndex}`}>
                <div className="promotion-admin-item promotion-featured-card">
                  <div className="featured-promotion-card promotion-ad-placeholder">
                    <div className="promotion-ad-copy">
                      <span className="eyebrow">BENDOR-X · РЕКЛАМНОЕ МЕСТО</span>
                      <h2>Здесь может быть Ваша реклама</h2>
                      <p>Покажите своё сообщество аудитории Bendor-X. Выберите одобренную группу и запустите продвижение за Telegram Stars.</p>
                    </div>
                    <button type="button" className="featured-visit-button" onClick={onOpenPromotion}>Разместить своё сообщество</button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="promotion-carousel-slide" key={`${item.promotion_id}-loop-${slideIndex}`}>
                <div className="promotion-admin-item promotion-featured-card">
                  {renderCommunityCard(item)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default PromotionCarousel;
