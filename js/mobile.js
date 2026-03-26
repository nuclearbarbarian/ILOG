/* ============================================================
   Mobile Layout — Additive module (never modifies existing JS)
   Follows Penney Design System tokens. See CLAUDE.md.

   Architecture: IIFE wraps existing Card/MapView/Sidebar
   functions via monkey-patching. State machine drives drawer
   transitions. All positioning uses top/bottom (never
   transform: translateY — known iOS Safari scroll bug).
   ============================================================ */

var MobileLayout = (function () {

  /* --- Constants --- */
  var BREAKPOINT = 768;
  var HANDLE_HEIGHT = 60;        // px — drawer grip area
  var HEADER_HEIGHT = 56;        // px — mobile header, matches CSS --mobile-header-height
  var STATE_COLLAPSED = 'collapsed';
  var STATE_PEEK = 'peek';
  var STATE_FULL = 'full';

  /* --- State --- */
  var _isMobile = false;
  var _initialized = false;        // true after first init() completes
  var _drawerState = STATE_COLLAPSED;
  var _prevDrawerState = STATE_COLLAPSED;
  var _closingFromPopstate = false;
  var _toastShown = false;
  var _scrimShown = false;

  /* --- DOM references --- */
  var sidebar, cardEl, backdrop, drawerHandle, handleLabel;

  /* --- Touch tracking --- */
  var _touchTarget = null;       // 'drawer' | 'card' | null
  var _resizeBound = false;      // prevent double-binding resize listener

  /* ========================================================
     INITIALIZATION
     ======================================================== */

  function init() {
    if (_initialized) return;        // already set up — skip
    if (window.innerWidth > BREAKPOINT) {
      // Not mobile at load time — still bind resize so we can
      // initialize later if the viewport shrinks
      bindResize();
      return;
    }

    _setupMobile();
  }

  /* Factored out so handleResize can call it for late mobile entry */
  function _setupMobile() {
    if (_initialized) return;
    _initialized = true;
    _isMobile = true;

    sidebar = document.getElementById('sidebar');
    cardEl = document.getElementById('detail-card');

    createBackdrop();
    createDrawerHandle();
    addCardGrip();
    wrapCardFunctions();
    bindDrawerTouch();
    bindCardTouch();
    bindHistory();
    bindCloseDelegate();
    bindResize();

    setDrawerState(STATE_COLLAPSED);

    // Onboarding toast — 2s delay, once per session
    setTimeout(showToast, 2000);
  }

  /* ========================================================
     BACKDROP — persistent DOM element, toggled via class
     ======================================================== */

  function createBackdrop() {
    backdrop = document.createElement('div');
    backdrop.className = 'mobile-backdrop';
    document.body.appendChild(backdrop);

    backdrop.addEventListener('click', function () {
      if (cardEl.classList.contains('detail-card--visible')) {
        Card.hide();
      } else if (_drawerState !== STATE_COLLAPSED) {
        setDrawerState(STATE_COLLAPSED);
      }
    });
  }

  function showBackdrop() {
    backdrop.classList.add('mobile-backdrop--visible');
  }

  function hideBackdrop() {
    backdrop.classList.remove('mobile-backdrop--visible');
  }

  /* ========================================================
     DRAWER — bottom sheet with three states
     ======================================================== */

  function createDrawerHandle() {
    drawerHandle = document.createElement('div');
    drawerHandle.className = 'drawer-handle';

    var grip = document.createElement('div');
    grip.className = 'drawer-grip';
    drawerHandle.appendChild(grip);

    handleLabel = document.createElement('span');
    handleLabel.className = 'drawer-handle__label';
    handleLabel.textContent = 'Explore data';
    drawerHandle.appendChild(handleLabel);

    // Insert as first child of sidebar
    sidebar.insertBefore(drawerHandle, sidebar.firstChild);

    // Tap toggles collapsed <-> peek
    drawerHandle.addEventListener('click', function () {
      // Skip if this click is the tail of a swipe
      if (_touchTarget) return;
      if (_drawerState === STATE_COLLAPSED) {
        setDrawerState(STATE_PEEK);
      } else {
        setDrawerState(STATE_COLLAPSED);
      }
    });
  }

  function setDrawerState(state) {
    // Always clear inline styles from touch tracking
    sidebar.style.top = '';
    sidebar.style.transition = '';

    // Skip no-op transitions (avoids unnecessary map.resize)
    if (state === _drawerState) return;

    sidebar.classList.remove('drawer--' + STATE_COLLAPSED, 'drawer--' + STATE_PEEK, 'drawer--' + STATE_FULL);
    sidebar.classList.add('drawer--' + state);
    _drawerState = state;

    // Backdrop
    if (state === STATE_COLLAPSED) {
      hideBackdrop();
      sidebar.scrollTop = 0;
    } else {
      showBackdrop();
    }

    // Handle label (cached ref, no querySelector needed)
    if (handleLabel) {
      handleLabel.textContent = state === STATE_COLLAPSED ? 'Explore data' : 'Close';
    }

    // Tell MapLibre its visible area changed
    if (typeof MapView !== 'undefined' && MapView.resize) {
      MapView.resize();
    }
  }

  function bindDrawerTouch() {
    var startY = 0;
    var startTop = 0;
    var startVh = 0;

    drawerHandle.addEventListener('touchstart', function (e) {
      startY = e.touches[0].clientY;
      startTop = sidebar.getBoundingClientRect().top;
      startVh = window.innerHeight;
      _touchTarget = 'drawer';
      sidebar.style.transition = 'none';
    }, { passive: true });

    drawerHandle.addEventListener('touchmove', function (e) {
      if (_touchTarget !== 'drawer') return;
      var dy = e.touches[0].clientY - startY;
      var newTop = startTop + dy;

      // Clamp between header and collapsed position
      newTop = Math.max(HEADER_HEIGHT, newTop);
      newTop = Math.min(startVh - HANDLE_HEIGHT, newTop);

      sidebar.style.top = newTop + 'px';
    }, { passive: true });

    drawerHandle.addEventListener('touchend', function () {
      if (_touchTarget !== 'drawer') return;

      var finalTop = sidebar.getBoundingClientRect().top;
      var vh = startVh;

      // Re-enable transition for snap animation
      sidebar.style.transition = '';

      // Snap to nearest state
      if (finalTop < vh * 0.25) {
        setDrawerState(STATE_FULL);
      } else if (finalTop < vh * 0.65) {
        setDrawerState(STATE_PEEK);
      } else {
        setDrawerState(STATE_COLLAPSED);
      }

      // Delay clearing to prevent click handler from firing
      setTimeout(function () { _touchTarget = null; }, 50);
    });
  }

  /* ========================================================
     CARD — half-sheet from bottom
     ======================================================== */

  function addCardGrip() {
    var grip = document.createElement('div');
    grip.className = 'card-grip';

    var bar = document.createElement('div');
    bar.className = 'card-grip__bar';
    grip.appendChild(bar);

    // Insert before the header inside the card
    var header = cardEl.querySelector('.detail-card__header');
    if (header) {
      cardEl.insertBefore(grip, header);
    }
  }

  function wrapCardFunctions() {
    // --- Wrap Card.hide ---
    var _origHide = Card.hide;
    Card.hide = function () {
      _origHide.call(Card);
      if (!_isMobile) return;

      cardEl.style.top = '';
      cardEl.classList.remove('detail-card--expanded');
      hideBackdrop();

      // Restore drawer to its pre-card state
      if (_prevDrawerState !== STATE_COLLAPSED) {
        setDrawerState(_prevDrawerState);
      }

      // Pop history unless this was triggered BY popstate
      if (!_closingFromPopstate && history.state && history.state.cardOpen) {
        history.back();
      }
    };

    // --- Wrap all show* methods ---
    var methods = ['showCounty', 'showField', 'showRefinery', 'showPipeline', 'showPowerPlant', 'showWell'];
    methods.forEach(function (method) {
      var orig = Card[method];
      Card[method] = function () {
        if (_isMobile) {
          // Reset card state from previous use
          cardEl.style.top = '';
          cardEl.classList.remove('detail-card--expanded');

          // Save current drawer state, then collapse for card
          _prevDrawerState = _drawerState;
          setDrawerState(STATE_COLLAPSED);
          showBackdrop();

          // History: push or replace (prevents stack accumulation)
          if (history.state && history.state.cardOpen) {
            history.replaceState({ cardOpen: true }, '');
          } else {
            history.pushState({ cardOpen: true }, '');
          }

          // Scrim hint on first card open
          if (!_scrimShown) {
            setTimeout(showScrimHint, 600);
            _scrimShown = true;
          }
        }
        orig.apply(Card, arguments);
      };
    });
  }

  function bindCardTouch() {
    var startY = 0;
    var startTop = 0;
    var active = false;
    var startedOnGrip = false;

    cardEl.addEventListener('touchstart', function (e) {
      startedOnGrip = !!e.target.closest('.card-grip');
      var atScrollTop = cardEl.scrollTop <= 0;

      // Only track from grip, or from body when scrolled to top
      if (!startedOnGrip && !atScrollTop) return;

      active = true;
      startY = e.touches[0].clientY;
      startTop = cardEl.getBoundingClientRect().top;
      cardEl.style.transition = 'none';
    }, { passive: true });

    cardEl.addEventListener('touchmove', function (e) {
      if (!active) return;

      var dy = e.touches[0].clientY - startY;

      // From body (not grip): only allow downward swipe
      if (!startedOnGrip && dy < 0) {
        active = false;
        cardEl.style.transition = '';
        return;
      }

      var newTop = startTop + dy;
      newTop = Math.max(HEADER_HEIGHT, newTop);
      cardEl.style.top = newTop + 'px';
    }, { passive: true });

    cardEl.addEventListener('touchend', function () {
      if (!active) return;
      active = false;

      var finalTop = cardEl.getBoundingClientRect().top;
      var vh = window.innerHeight;

      // Re-enable transition
      cardEl.style.transition = '';

      if (finalTop > vh * 0.75) {
        // Dismiss
        Card.hide();
      } else if (finalTop < vh * 0.25) {
        // Expand to full
        cardEl.style.top = '';
        cardEl.classList.add('detail-card--expanded');
      } else {
        // Snap back to half-sheet
        cardEl.style.top = '';
        cardEl.classList.remove('detail-card--expanded');
      }
    });
  }

  /* ========================================================
     HISTORY — back button closes card
     ======================================================== */

  function bindHistory() {
    window.addEventListener('popstate', function () {
      if (!_isMobile) return;
      if (cardEl.classList.contains('detail-card--visible')) {
        _closingFromPopstate = true;
        Card.hide();
        _closingFromPopstate = false;
      }
    });
  }

  /* ========================================================
     CLOSE BUTTON DELEGATION
     Catches close button clicks at document level as backup.
     ======================================================== */

  function bindCloseDelegate() {
    document.addEventListener('click', function (e) {
      if (!_isMobile) return;
      if (e.target.id === 'card-close' || e.target.closest('#card-close')) {
        Card.hide();
      }
    });
  }

  /* ========================================================
     TOAST — "Tap a county or field to see details"
     ======================================================== */

  function showToast() {
    if (!_isMobile || _toastShown) return;
    _toastShown = true;

    var toast = document.createElement('div');
    toast.className = 'mobile-toast';
    toast.textContent = 'Tap a county or field to see details';
    document.body.appendChild(toast);

    // Force reflow then show
    requestAnimationFrame(function () {
      toast.classList.add('mobile-toast--visible');
    });

    // Auto-dismiss after 4s
    setTimeout(function () {
      toast.classList.remove('mobile-toast--visible');
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, 4000);
  }

  /* ========================================================
     SCRIM HINT — "Swipe down to close" on first card
     ======================================================== */

  function showScrimHint() {
    if (!cardEl.classList.contains('detail-card--visible')) return;

    var hint = document.createElement('div');
    hint.className = 'scrim-hint';
    hint.textContent = 'Swipe down to close';
    cardEl.appendChild(hint);

    setTimeout(function () {
      hint.classList.add('scrim-hint--fade');
      setTimeout(function () {
        if (hint.parentNode) hint.parentNode.removeChild(hint);
      }, 500);
    }, 2500);
  }

  /* ========================================================
     RESIZE — debounced, cleans up on desktop switch
     ======================================================== */

  function bindResize() {
    if (_resizeBound) return;
    _resizeBound = true;
    var timer;
    window.addEventListener('resize', function () {
      clearTimeout(timer);
      timer = setTimeout(handleResize, 250);
    });
  }

  function handleResize() {
    var nowMobile = window.innerWidth <= BREAKPOINT;

    if (_isMobile && !nowMobile) {
      // Switching to desktop — clean up all mobile state
      _isMobile = false;
      _drawerState = STATE_COLLAPSED;
      sidebar.classList.remove('drawer--' + STATE_COLLAPSED, 'drawer--' + STATE_PEEK, 'drawer--' + STATE_FULL);
      sidebar.style.top = '';
      sidebar.style.transition = '';
      cardEl.classList.remove('detail-card--expanded');
      cardEl.style.top = '';
      cardEl.style.transition = '';
      hideBackdrop();
    } else if (!_isMobile && nowMobile) {
      // Switching to mobile — run full setup if first time, else re-enable
      if (!_initialized) {
        _setupMobile();
      } else {
        _isMobile = true;
        setDrawerState(STATE_COLLAPSED);
      }
    }
  }

  /* ========================================================
     PUBLIC API
     ======================================================== */

  return {
    init: init
  };

})();

/* --- Bootstrap: run after DOM is ready --- */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', MobileLayout.init);
} else {
  MobileLayout.init();
}
