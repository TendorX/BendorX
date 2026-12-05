import { useEffect, useMemo, useRef, useState } from 'react';

function PromotionCarousel({ slides, renderCommunityCard, onOpenPromotion }) {
  const trackRef = useRef(null);
  const indexRef = useRef(1);
  const movingRef = useRef(false);
  const dragFrameRef = useRef(0);
  const autoplayTimerRef = useRef(0);
  const transitionFallbackRef = useRef(0);
  const transitionStartedAtRef = useRef(0);
  const transitionResetFrameRef = useRef(0);
  const transitionRestoreFrameRef = useRef(0);
  const pendingDeltaRef = useRef(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const dragRef = useRef({ pointerId: null, startX: 0, startY: 0, startTime: 0, startTranslateX: 0, axis: null, dragging: false });
  const loopSlides = useMemo(
    () => slides.length > 1 ? [slides[slides.length - 1], ...slides, slides[0]] : slides,
    [slides]
  );

  const clearAutoplay = () => {
    if (autoplayTimerRef.current) window.clearTimeout(autoplayTimerRef.current);
    autoplayTimerRef.current = 0;
  };

  const clearTransitionFallback = () => {
    if (transitionFallbackRef.current) window.clearTimeout(transitionFallbackRef.current);
    transitionFallbackRef.current = 0;
  };

  const clearSnapFrames = (restoreTransition = false) => {
    if (transitionResetFrameRef.current) window.cancelAnimationFrame(transitionResetFrameRef.current);
    if (transitionRestoreFrameRef.current) window.cancelAnimationFrame(transitionRestoreFrameRef.current);
    transitionResetFrameRef.current = 0;
    transitionRestoreFrameRef.current = 0;
    if (restoreTransition && trackRef.current) trackRef.current.style.transition = '';
  };

  const setTrackPosition = (nextIndex, animate = true) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = animate ? '' : 'none';
    track.style.transform = `translate3d(-${nextIndex * 100}%, 0, 0)`;
  };

  const readTranslateX = (track) => {
    if (!track) return 0;
    const transform = window.getComputedStyle(track).transform;
    if (!transform || transform === 'none') return -(indexRef.current * track.clientWidth);
    const values = transform.slice(transform.indexOf('(') + 1, -1).split(',').map(Number);
    return values.length >= 16 ? values[12] : values.length >= 6 ? values[4] : -(indexRef.current * track.clientWidth);
  };

  const updateActiveIndex = (trackIndex) => {
    if (slides.length) setActiveIndex(((trackIndex - 1) % slides.length + slides.length) % slides.length);
  };

  const restartAutoplay = () => {
    clearAutoplay();
    if (slides.length <= 1) return;
    autoplayTimerRef.current = window.setTimeout(() => {
      autoplayTimerRef.current = 0;
      if (!movingRef.current && !dragRef.current.dragging) startTransition(indexRef.current + 1);
    }, 3000);
  };

  const finishTransition = () => {
    if (!movingRef.current || dragRef.current.axis === 'horizontal') return;
    clearTransitionFallback();
    const currentIndex = indexRef.current;
    if (currentIndex === slides.length + 1 || currentIndex === 0) {
      const nextIndex = currentIndex === 0 ? slides.length : 1;
      indexRef.current = nextIndex;
      updateActiveIndex(nextIndex);
      setTrackPosition(nextIndex, false);
      clearSnapFrames();
      transitionResetFrameRef.current = window.requestAnimationFrame(() => {
        transitionResetFrameRef.current = 0;
        transitionRestoreFrameRef.current = window.requestAnimationFrame(() => {
          transitionRestoreFrameRef.current = 0;
          if (dragRef.current.dragging) return;
          const track = trackRef.current;
          if (track) track.style.transition = '';
          movingRef.current = false;
          restartAutoplay();
        });
      });
      return;
    }
    movingRef.current = false;
    restartAutoplay();
  };

  const startTransition = (nextIndex) => {
    if (slides.length <= 1 || dragRef.current.dragging) return;
    clearSnapFrames();
    clearTransitionFallback();
    movingRef.current = true;
    indexRef.current = nextIndex;
    updateActiveIndex(nextIndex);
    transitionStartedAtRef.current = performance.now();
    setTrackPosition(nextIndex, true);
    transitionFallbackRef.current = window.setTimeout(finishTransition, 700);
  };

  const moveTo = (nextIndex) => {
    if (movingRef.current || slides.length <= 1) return;
    startTransition(nextIndex);
  };

  const goToDot = (dotIndex) => {
    if (slides.length <= 1 || dotIndex === activeIndex) {
      restartAutoplay();
      return;
    }
    if (movingRef.current) return;
    moveTo(dotIndex + 1);
  };

  useEffect(() => {
    const initialIndex = slides.length > 1 ? 1 : 0;
    indexRef.current = initialIndex;
    movingRef.current = false;
    setActiveIndex(0);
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
      clearAutoplay();
      clearTransitionFallback();
      clearSnapFrames();
      if (dragFrameRef.current) window.cancelAnimationFrame(dragFrameRef.current);
    };
  }, [slides.length]);

  const handlePointerDown = (event) => {
    if (slides.length <= 1 || !event.isPrimary || event.button !== 0) return;
    clearAutoplay();
    const snapWasPending = Boolean(transitionResetFrameRef.current || transitionRestoreFrameRef.current);
    clearSnapFrames(true);
    if (snapWasPending) movingRef.current = false;
    const track = trackRef.current;
    const startTranslateX = readTranslateX(track);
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
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch {}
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
      if (absX > 10 && absX > absY * 1.15) {
        drag.axis = 'horizontal';
        drag.startTranslateX = readTranslateX(track);
        clearTransitionFallback();
        clearSnapFrames();
        track.style.transition = 'none';
        track.style.transform = `translate3d(${drag.startTranslateX}px, 0, 0)`;
        movingRef.current = false;
        transitionStartedAtRef.current = performance.now();
        if (event.currentTarget?.dataset) event.currentTarget.dataset.suppressClick = 'true';
      } else if (absY > 10 && absY > absX * 1.15) {
        drag.axis = 'vertical';
      } else {
        return;
      }
    }
    if (drag.axis === 'vertical') {
      dragRef.current = { pointerId: null, startX: 0, startY: 0, startTime: 0, startTranslateX: 0, axis: null, dragging: false };
      restartAutoplay();
      return;
    }
    if (drag.axis !== 'horizontal') return;
    pendingDeltaRef.current = delta;
    if (!dragFrameRef.current) {
      dragFrameRef.current = window.requestAnimationFrame(() => {
        dragFrameRef.current = 0;
        const currentTrack = trackRef.current;
        if (!currentTrack || !dragRef.current.dragging || dragRef.current.axis !== 'horizontal') return;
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
    const currentTranslateX = drag.startTranslateX + (wasHorizontal ? delta : 0);
    dragRef.current = { pointerId: null, startX: 0, startY: 0, startTime: 0, startTranslateX: 0, axis: null, dragging: false };
    if (dragFrameRef.current) {
      window.cancelAnimationFrame(dragFrameRef.current);
      dragFrameRef.current = 0;
    }
    if (!wasHorizontal) {
      restartAutoplay();
      return;
    }

    let baseIndex = Math.round(-currentTranslateX / width);
    if (baseIndex <= 0) baseIndex = 1;
    if (baseIndex >= slides.length + 1) baseIndex = slides.length;
    const nextIndex = shouldChange ? baseIndex + (delta < 0 ? 1 : -1) : baseIndex;
    const targetTranslateX = -(nextIndex * width);
    if (!shouldChange && Math.abs(targetTranslateX - currentTranslateX) < 1) {
      indexRef.current = nextIndex;
      updateActiveIndex(nextIndex);
      setTrackPosition(nextIndex, false);
      transitionRestoreFrameRef.current = requestAnimationFrame(() => {
        transitionRestoreFrameRef.current = 0;
        if (dragRef.current.dragging) return;
        if (trackRef.current) trackRef.current.style.transition = '';
        movingRef.current = false;
        restartAutoplay();
      });
      return;
    }
    startTransition(nextIndex);
  };

  const handleTransitionEnd = (event) => {
    if (event.target !== event.currentTarget || event.propertyName !== 'transform' || slides.length <= 1) return;
    if (!movingRef.current || dragRef.current.axis === 'horizontal') return;
    if (event.timeStamp + 1 < transitionStartedAtRef.current) return;
    finishTransition();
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
        {slides.length > 1 && (
          <div className="promotion-carousel-dots" role="tablist" aria-label="Баннеры">
            {slides.map((slide, dotIndex) => (
              <button
                key={slide.promotion_id || slide.id || dotIndex}
                type="button"
                className={`promotion-carousel-dot${dotIndex === activeIndex ? ' active' : ''}`}
                onClick={() => goToDot(dotIndex)}
                aria-label={`Показать баннер ${dotIndex + 1}`}
                aria-current={dotIndex === activeIndex ? 'true' : undefined}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default PromotionCarousel;
