/* ============================================
   MODAL MOBILE CONTROLLER - focus/picker/back
   ============================================ */

export const ModalMobileController = (() => {
    const PICKER_FIELD_IDS = ['edit-data', 'edit-ora'];
    const KEYBOARD_TRANSITION_THRESHOLD = 100;
    const INTERACTIVE_TOUCH_SELECTOR = 'input, textarea, select, button, .sd-item, .tag-input-container';
    const FIELD_RETARGET_SELECTOR = 'input, textarea, select, .searchable-dropdown, .tag-input-container';
    const ALIGNABLE_DROPDOWN_SELECTOR = '#sd-categoria, #sd-tags';
    const strictGuardBound = new WeakSet();
    const focusScrollControllers = new WeakMap();
    const modalViewportStates = new WeakMap();

    function noop() { }

    function getDocument(options) {
        return options.document || (typeof document !== 'undefined' ? document : null);
    }

    function getWindow(options) {
        return options.window || (typeof window !== 'undefined' ? window : null);
    }

    function isAppleTouchDevice(options = {}) {
        if (typeof options.isAppleTouch === 'boolean') return options.isAppleTouch;

        const win = getWindow(options);
        const nav = options.navigator ||
            (win && win.navigator) ||
            (typeof navigator !== 'undefined' ? navigator : null);
        if (!nav) return false;

        const ua = String(nav.userAgent || '');
        const platform = String(nav.platform || '');
        const maxTouchPoints = Number(nav.maxTouchPoints || 0);

        return /iP(?:hone|ad|od)/i.test(ua) ||
            (platform === 'MacIntel' && maxTouchPoints > 1);
    }

    function getViewportHeight(options = {}) {
        const win = getWindow(options);
        const doc = getDocument(options);

        if (win.visualViewport && Number.isFinite(win.visualViewport.height)) {
            return win.visualViewport.height;
        }

        return win.innerHeight || (doc.documentElement && doc.documentElement.clientHeight) || 0;
    }

    function isModalOpen(options = {}) {
        return !!(options.isModalOpen && options.isModalOpen());
    }

    function getOpenDropdown(options = {}) {
        const doc = getDocument(options);
        if (!doc || typeof doc.querySelector !== 'function') return null;
        return doc.querySelector('#edit-modal .searchable-dropdown.open');
    }

    function getActivePlainField(options = {}) {
        const doc = getDocument(options);
        const modal = doc.getElementById('edit-modal');
        const el = doc.activeElement;

        if (!isModalOpen(options) || !modal || !el || !modal.contains(el)) return null;
        if (el.closest('.searchable-dropdown')) return null;

        if (el.matches('input[type="date"], input[type="time"]')) return null;
        return el.matches('input, textarea, select') ? el : null;
    }

    function blur(el) {
        try { el.blur(); } catch (_) { }
    }

    function clearPickerVisuals(doc) {
        PICKER_FIELD_IDS.forEach(id => {
            const el = doc.getElementById(id);
            if (el) el.classList.remove('picker-open');
        });
    }

    function bindNonStickyNativePicker(el, options = {}) {
        if (!el || typeof el.showPicker !== 'function') return;
        if (isAppleTouchDevice(options)) return;

        const doc = getDocument(options);
        const win = getWindow(options);
        const defer = options.setTimeout ||
            (typeof setTimeout === 'function' ? setTimeout : callback => callback());
        let openedProgrammatically = false;

        const clearSelection = () => {
            if (typeof options.clearSelection === 'function') {
                options.clearSelection();
            }
        };

        const openPicker = e => {
            openedProgrammatically = true;
            e.preventDefault();
            e.stopPropagation();

            clearSelection();

            if (doc.activeElement === el) blur(el);

            try {
                el.classList.add('picker-open');
                el.showPicker();
            } catch (_) {
                openedProgrammatically = false;
                el.classList.remove('picker-open');
                try { el.focus(); } catch (__) { }
                return;
            }

            defer(() => {
                if (doc.activeElement === el) blur(el);
                openedProgrammatically = false;
            }, 0);
        };

        el.addEventListener('pointerdown', openPicker);

        const closeVisuals = e => {
            if (e.target !== el) {
                el.classList.remove('picker-open');
            }
        };

        doc.addEventListener('pointerdown', closeVisuals, { passive: true });
        win.addEventListener('focus', () => {
            el.classList.remove('picker-open');
        });

        el.addEventListener('focus', () => {
            if (!openedProgrammatically) {
                blur(el);
                el.classList.remove('picker-open');
                return;
            }

            defer(() => {
                if (doc.activeElement === el) blur(el);
            }, 0);
        });

        el.addEventListener('change', () => {
            el.classList.remove('picker-open');
        });

        el.addEventListener('blur', () => {
            el.classList.remove('picker-open');
        });

        el.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') {
                if (typeof el.showPicker !== 'function') return;
                e.preventDefault();

                clearSelection();

                try {
                    el.classList.add('picker-open');
                    el.showPicker();
                } catch (_) {
                    el.classList.remove('picker-open');
                }

                defer(() => {
                    if (doc.activeElement === el) blur(el);
                }, 0);
            } else if (e.key === 'Escape') {
                el.classList.remove('picker-open');
                blur(el);
            }
        });
    }

    function pushHistoryState(options = {}) {
        if (typeof options.pushUiState === 'function') {
            options.pushUiState({ panel: 'modal' });
        }
    }

    function ensureInteractionState(options = {}) {
        if (!isModalOpen(options) ||
            (options.isInteractionActive && options.isInteractionActive())) {
            return;
        }

        if (typeof options.setInteractionActive === 'function') {
            options.setInteractionActive(true);
        }

        if (typeof options.pushUiState === 'function') {
            options.pushUiState({ panel: 'modal-interaction' });
        }
    }

    function releaseInteractionState(options = {}) {
        if (!(options.isInteractionActive && options.isInteractionActive())) return;

        if (typeof options.setInteractionActive === 'function') {
            options.setInteractionActive(false);
        }

        if (typeof options.consumeUiState === 'function') {
            options.consumeUiState();
        }
    }

    function clearSelection(options = {}) {
        const doc = getDocument(options);
        const win = getWindow(options);
        const dropdown = getOpenDropdown(options);

        if (dropdown) {
            const sdInput = dropdown.querySelector('.sd-input');
            if (sdInput) {
                blur(sdInput);
            }
            if (typeof options.closeDropdown === 'function') {
                options.closeDropdown(dropdown);
            } else if (!sdInput) {
                dropdown.classList.remove('open');
            }
        }

        const active = getActivePlainField(options);
        if (active) blur(active);

        clearPickerVisuals(doc);

        const sel = win.getSelection ? win.getSelection() : null;
        if (sel && sel.rangeCount > 0) {
            try { sel.removeAllRanges(); } catch (_) { }
        }
    }

    function shouldBlurForViewportChange(el, delta) {
        if (!el || delta <= KEYBOARD_TRANSITION_THRESHOLD) return false;

        const type = (el.type || '').toLowerCase();
        const isTextLike =
            el.tagName === 'TEXTAREA' ||
            ['text', 'number', 'search', 'email', 'tel', 'url', 'password'].includes(type);
        const isPicker = type === 'date' || type === 'time';

        return isTextLike || isPicker;
    }

    function handleViewportChange(options = {}) {
        const doc = getDocument(options);
        const currentHeight = getViewportHeight(options);
        const prevHeight = typeof options.getLastViewportHeight === 'function'
            ? options.getLastViewportHeight()
            : 0;
        const delta = prevHeight > 0 ? (currentHeight - prevHeight) : 0;

        if (prevHeight > 0) {
            if (isModalOpen(options)) {
                const modal = doc && typeof doc.getElementById === 'function'
                    ? doc.getElementById('edit-modal')
                    : null;
                let vpState = modal ? modalViewportStates.get(modal) : null;
                if (modal && !vpState) {
                    vpState = { baselineHeight: Math.max(prevHeight, currentHeight), keyboardOpen: false };
                    modalViewportStates.set(modal, vpState);
                }

                let keyboardJustClosed = delta > KEYBOARD_TRANSITION_THRESHOLD;
                let keyboardJustOpened = delta < -KEYBOARD_TRANSITION_THRESHOLD;

                if (vpState) {
                    if (currentHeight > vpState.baselineHeight) {
                        vpState.baselineHeight = currentHeight;
                    }
                    const shrunkBy = vpState.baselineHeight - currentHeight;
                    if (!vpState.keyboardOpen && shrunkBy > KEYBOARD_TRANSITION_THRESHOLD) {
                        vpState.keyboardOpen = true;
                        keyboardJustOpened = true;
                    } else if (vpState.keyboardOpen && shrunkBy < 40) {
                        vpState.keyboardOpen = false;
                        keyboardJustClosed = true;
                    }
                    if (keyboardJustClosed) {
                        vpState.keyboardOpen = false;
                    }
                }

                const active = getActivePlainField(options);
                const focusScroll = modal && focusScrollControllers.get(modal);

                if (keyboardJustClosed && active && shouldBlurForViewportChange(active, Math.max(delta, KEYBOARD_TRANSITION_THRESHOLD + 1))) {
                    blur(active);
                } else if (keyboardJustClosed) {
                    const openDropdown = getOpenDropdown(options);
                    if (openDropdown) {
                        let exited = false;
                        if (typeof options.exitDropdownEditing === 'function') {
                            exited = !!options.exitDropdownEditing(openDropdown);
                        } else {
                            const sdInput = openDropdown.querySelector('.sd-input');
                            if (sdInput && !sdInput.readOnly) {
                                sdInput.readOnly = true;
                                exited = true;
                            }
                        }
                        if (focusScroll && typeof focusScroll.returnToBase === 'function') {
                            focusScroll.returnToBase({ smooth: true });
                        } else if (exited && focusScroll && typeof focusScroll.reset === 'function') {
                            focusScroll.reset();
                        }
                    } else if (focusScroll && typeof focusScroll.returnToBase === 'function') {
                        const activeGroup = getAlignableFormGroup(doc && doc.activeElement, modal);
                        if (!activeGroup) {
                            focusScroll.returnToBase({ smooth: true });
                        }
                    }
                } else if (keyboardJustOpened) {
                    if (focusScroll && typeof focusScroll.realign === 'function') {
                        focusScroll.realign(doc && doc.activeElement, { smooth: false });
                    }
                }
            }

            if (options.isFilterOpen && options.isFilterOpen()) {
                const searchInput = doc.getElementById('search-input');
                if (searchInput && doc.activeElement === searchInput && delta > KEYBOARD_TRANSITION_THRESHOLD) {
                    blur(searchInput);
                }
            }

            if (options.getCurrentPage && options.getCurrentPage() === 'timeline') {
                const expenseInput = doc.getElementById('expense-input');
                if (expenseInput && doc.activeElement === expenseInput && delta > KEYBOARD_TRANSITION_THRESHOLD) {
                    blur(expenseInput);
                }
            }
        }

        if (typeof options.setLastViewportHeight === 'function') {
            options.setLastViewportHeight(currentHeight);
        }
    }

    function startViewportWatch(options = {}) {
        stopViewportWatch(options);

        const initialHeight = getViewportHeight(options);
        const doc = getDocument(options);
        const modal = doc && typeof doc.getElementById === 'function'
            ? doc.getElementById('edit-modal')
            : null;
        if (modal) {
            modalViewportStates.set(modal, {
                baselineHeight: initialHeight,
                keyboardOpen: false
            });
        }

        if (typeof options.setLastViewportHeight === 'function') {
            options.setLastViewportHeight(initialHeight);
        }

        const setTimer = options.setInterval ||
            (typeof setInterval === 'function' ? setInterval : callback => callback());
        const timerId = setTimer(() => {
            handleViewportChange(options);
        }, 120);

        if (typeof options.setKeyboardWatchTimer === 'function') {
            options.setKeyboardWatchTimer(timerId);
        }
    }

    function stopViewportWatch(options = {}) {
        const timerId = typeof options.getKeyboardWatchTimer === 'function'
            ? options.getKeyboardWatchTimer()
            : null;
        const clearTimer = options.clearInterval ||
            (typeof clearInterval === 'function' ? clearInterval : noop);

        if (timerId) {
            clearTimer(timerId);
            if (typeof options.setKeyboardWatchTimer === 'function') {
                options.setKeyboardWatchTimer(null);
            }
        }
    }

    function blurPickerOnReturn(options = {}) {
        const doc = getDocument(options);
        const defer = options.setTimeout ||
            (typeof setTimeout === 'function' ? setTimeout : callback => callback());

        if (options.formController && typeof options.formController.clearPickerVisuals === 'function') {
            options.formController.clearPickerVisuals(doc);
        }

        if (!isModalOpen(options)) return;

        const active = getActivePlainField(options);
        if (!active) return;

        const type = (active.type || '').toLowerCase();
        if (type === 'date' || type === 'time') {
            defer(() => {
                if (doc.activeElement === active) blur(active);
            }, 0);
        }
    }

    function closestTarget(target, selector) {
        return target && typeof target.closest === 'function'
            ? target.closest(selector)
            : null;
    }

    function canScrollElementHorizontally(el) {
        if (!el || el.readOnly) return false;
        if (Number.isFinite(el.scrollWidth) && Number.isFinite(el.clientWidth)) {
            return el.scrollWidth > el.clientWidth;
        }
        return true;
    }

    /**
     * Prevents horizontal and non-scrollable rubber-band touch dragging while
     * preserving vertical scrolling inside configured containers.
     */
    function bindVerticalTouchLock(container, config = {}) {
        if (!container || typeof container.addEventListener !== 'function') return false;

        const scrollSelector = config.scrollSelector || '';
        const bypassSelector = config.bypassSelector || '';
        const nativeFieldSelector = config.nativeFieldSelector || '';
        let touchStart = null;
        let lockedAxis = null;

        const resetTouch = () => {
            touchStart = null;
            lockedAxis = null;
        };

        container.addEventListener('touchstart', event => {
            const touch = event && event.touches && event.touches[0];
            touchStart = touch
                ? { x: Number(touch.clientX || 0), y: Number(touch.clientY || 0) }
                : null;
            lockedAxis = null;
        }, { passive: true });

        container.addEventListener('touchmove', event => {
            if (!event) return;
            const target = event.target;

            if (bypassSelector) {
                const bypassEl = closestTarget(target, bypassSelector);
                if (bypassEl) {
                    const isTextarea = String(bypassEl.tagName || '').toUpperCase() === 'TEXTAREA';
                    if (!isTextarea || canScrollElementHorizontally(bypassEl)) {
                        return;
                    }
                }
            }

            const scrollEl = scrollSelector ? closestTarget(target, scrollSelector) : null;
            const cannotScrollVertically = !!scrollEl &&
                Number.isFinite(scrollEl.scrollHeight) &&
                Number.isFinite(scrollEl.clientHeight) &&
                scrollEl.scrollHeight <= scrollEl.clientHeight;
            const isNativeField = nativeFieldSelector && !!closestTarget(target, nativeFieldSelector);

            if (!scrollEl || (cannotScrollVertically && !isNativeField)) {
                if (typeof event.preventDefault === 'function') event.preventDefault();
                return;
            }

            const touch = event.touches && event.touches[0];
            if (!touchStart || !touch) return;

            const dx = Number(touch.clientX || 0) - touchStart.x;
            const dy = Number(touch.clientY || 0) - touchStart.y;

            if (!lockedAxis && Math.max(Math.abs(dx), Math.abs(dy)) >= 6) {
                lockedAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            }

            if (lockedAxis === 'x' && typeof event.preventDefault === 'function') {
                event.preventDefault();
            }
        }, { passive: false });

        container.addEventListener('touchend', resetTouch, { passive: true });
        container.addEventListener('touchcancel', resetTouch, { passive: true });

        return true;
    }

    function bindOverlayTouchLock(options = {}) {
        const doc = getDocument(options);
        if (!doc || typeof doc.querySelectorAll !== 'function') return 0;

        const overlays = Array.from(doc.querySelectorAll('.overlay') || []);
        let boundCount = 0;

        overlays.forEach(overlay => {
            if (bindVerticalTouchLock(overlay, {
                scrollSelector: '.modal-body, .sd-list',
                bypassSelector: 'textarea',
                nativeFieldSelector: 'input, textarea, select'
            })) {
                boundCount += 1;
            }
        });

        return boundCount;
    }

    function isPointInsideRect(x, y, el) {
        if (!el || typeof el.getBoundingClientRect !== 'function') return true;
        if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) return true;
        const rect = el.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) return true;
        return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    }

    /**
     * Impedisce che la touch adjustment del browser mobile (es. Chrome Android)
     * reindirizzi un tap sullo sfondo della modale verso un campo vicino.
     */
    function bindStrictFieldTouchGuard(options = {}) {
        const doc = getDocument(options);
        const modal = options.modal ||
            (doc && typeof doc.getElementById === 'function' ? doc.getElementById('edit-modal') : null);
        if (!modal || typeof modal.addEventListener !== 'function') return false;
        if (strictGuardBound.has(modal)) return false;

        strictGuardBound.add(modal);
        const now = typeof options.now === 'function' ? options.now : () => Date.now();
        let suppressRetargetUntil = 0;
        let backgroundTouch = null;

        const blurActiveFieldInModal = () => {
            const active = doc && doc.activeElement;
            if (!active || active === doc.body || active === doc.documentElement) return;
            if (typeof modal.contains === 'function' && !modal.contains(active)) return;
            if (typeof active.matches === 'function' && !active.matches('input, textarea, select')) return;
            blur(active);
        };

        modal.addEventListener('pointerdown', event => {
            if (!event || event.pointerType !== 'touch') return;
            const interactive = closestTarget(event.target, INTERACTIVE_TOUCH_SELECTOR);
            if (interactive && isPointInsideRect(Number(event.clientX), Number(event.clientY), interactive)) {
                suppressRetargetUntil = 0;
                return;
            }
            const field = closestTarget(event.target, FIELD_RETARGET_SELECTOR);
            if (field) {
                suppressRetargetUntil = now() + 500;
                if (typeof event.preventDefault === 'function') event.preventDefault();
                if (typeof event.stopPropagation === 'function') event.stopPropagation();
            }
        }, true);

        modal.addEventListener('touchstart', event => {
            const touch = event && event.touches && event.touches[0];
            const interactive = closestTarget(event && event.target, INTERACTIVE_TOUCH_SELECTOR);
            if (interactive && (!touch || isPointInsideRect(Number(touch.clientX), Number(touch.clientY), interactive))) {
                suppressRetargetUntil = 0;
                backgroundTouch = null;
                return;
            }

            backgroundTouch = touch
                ? { x: Number(touch.clientX || 0), y: Number(touch.clientY || 0), moved: false }
                : { x: 0, y: 0, moved: false };
            suppressRetargetUntil = now() + 600;
        }, { capture: true, passive: true });

        modal.addEventListener('touchmove', event => {
            if (!backgroundTouch || backgroundTouch.moved) return;
            const touch = event && event.touches && event.touches[0];
            if (!touch) return;
            if (Math.hypot(Number(touch.clientX || 0) - backgroundTouch.x, Number(touch.clientY || 0) - backgroundTouch.y) > 10) {
                backgroundTouch.moved = true;
            }
        }, { capture: true, passive: true });

        modal.addEventListener('touchend', () => {
            if (!backgroundTouch) return;
            backgroundTouch = null;
            suppressRetargetUntil = now() + 500;
        }, { capture: true, passive: true });

        modal.addEventListener('touchcancel', () => {
            backgroundTouch = null;
        }, { capture: true, passive: true });

        const blockRetargetedMouse = event => {
            if (now() >= suppressRetargetUntil) return;
            const field = closestTarget(event && event.target, FIELD_RETARGET_SELECTOR);
            if (!field) return;

            if (typeof event.preventDefault === 'function') event.preventDefault();
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
            blurActiveFieldInModal();
        };

        modal.addEventListener('mousedown', blockRetargetedMouse, true);
        modal.addEventListener('click', blockRetargetedMouse, true);

        modal.addEventListener('focusin', event => {
            if (now() >= suppressRetargetUntil) return;
            const field = closestTarget(event && event.target, 'input, textarea, select');
            if (field) {
                if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
                blur(field);
            }
        }, true);

        return true;
    }

    function getAlignableFormGroup(el, modal) {
        if (!el || el.readOnly) return null;
        if (modal && typeof modal.contains === 'function' && !modal.contains(el)) return null;

        if (el.id === 'edit-nota') {
            return closestTarget(el, '.form-group');
        }

        const dropdown = closestTarget(el, ALIGNABLE_DROPDOWN_SELECTOR);
        if (!dropdown) return null;

        const isInput = (typeof el.matches === 'function' && el.matches('.sd-input')) ||
            String(el.tagName || '').toUpperCase() === 'TEXTAREA';
        return isInput ? closestTarget(dropdown, '.form-group') : null;
    }

    function getBodyPadding(modalBody, win) {
        if (win && typeof win.getComputedStyle === 'function') {
            const style = win.getComputedStyle(modalBody);
            const top = parseFloat(style && style.paddingTop);
            const bottom = parseFloat(style && style.paddingBottom);
            return {
                top: Number.isFinite(top) ? top : 16,
                bottom: Number.isFinite(bottom) ? bottom : 16
            };
        }
        return { top: 16, bottom: 16 };
    }

    function scrollBodyTo(modalBody, top, smooth) {
        if (!smooth) {
            modalBody.scrollTop = top;
            return;
        }
        if (typeof modalBody.scrollTo === 'function') {
            modalBody.scrollTo({ top, behavior: 'smooth' });
        } else {
            modalBody.scrollTop = top;
        }
    }

    /**
     * Scorre .modal-body verso l'alto per portare in prima riga i campi
     * Categoria (al 2° tap editabile), Tag (quando editabile) e Nota,
     * mantenendo fermo .modal-header e tornando alla base quando nulla e selezionato.
     */
    function bindFocusScrollAlignment(options = {}) {
        const doc = getDocument(options);
        const win = getWindow(options);
        const modal = options.modal ||
            (doc && typeof doc.getElementById === 'function' ? doc.getElementById('edit-modal') : null);
        if (!modal || typeof modal.addEventListener !== 'function') return false;
        if (focusScrollControllers.has(modal)) return false;

        const modalBody = typeof modal.querySelector === 'function'
            ? modal.querySelector('.modal-body')
            : null;
        if (!modalBody) return false;

        const setTimer = options.setTimeout ||
            (typeof setTimeout === 'function' ? setTimeout : callback => { callback(); return 0; });
        const clearTimer = options.clearTimeout ||
            (typeof clearTimeout === 'function' ? clearTimeout : noop);

        let basePaddingTop = 16;
        let basePaddingBottom = 16;
        let extraPaddingBottom = 0;
        let lockedHeight = null;
        let activeGroup = null;
        let resetTimerId = null;
        let cleanupTimerId = null;
        let settleTimerId = null;
        let touchEndTimerId = null;
        let deferredAlignTimerId = null;
        let inTouchEnd = false;
        let deferredAlignGroup = null;

        const clearTimers = () => {
            if (resetTimerId !== null) {
                clearTimer(resetTimerId);
                resetTimerId = null;
            }
            if (cleanupTimerId !== null) {
                clearTimer(cleanupTimerId);
                cleanupTimerId = null;
            }
            if (settleTimerId !== null) {
                clearTimer(settleTimerId);
                settleTimerId = null;
            }
            if (deferredAlignTimerId !== null) {
                clearTimer(deferredAlignTimerId);
                deferredAlignTimerId = null;
            }
            deferredAlignGroup = null;
        };

        const applyExtraPadding = value => {
            const next = Math.max(0, Math.ceil(value));
            extraPaddingBottom = next;
            if (!modalBody.style) return;
            modalBody.style.paddingBottom = next > 0
                ? `${basePaddingBottom + next}px`
                : '';
        };

        const releaseLayoutLock = () => {
            extraPaddingBottom = 0;
            lockedHeight = null;
            activeGroup = null;
            if (modalBody.style) modalBody.style.paddingBottom = '';
            if (modal.style) modal.style.height = '';
        };

        const computeTargetScrollTop = group => {
            if (typeof modalBody.getBoundingClientRect !== 'function' ||
                typeof group.getBoundingClientRect !== 'function') {
                return 0;
            }
            const bodyRect = modalBody.getBoundingClientRect();
            const groupRect = group.getBoundingClientRect();
            return Math.max(0, Math.round((modalBody.scrollTop || 0) + (groupRect.top - bodyRect.top) - basePaddingTop));
        };

        const computeNeededExtraPadding = targetScrollTop => {
            const clientHeight = Number(modalBody.clientHeight || 0);
            const scrollHeight = Number(modalBody.scrollHeight || 0);
            if (clientHeight <= 0 || scrollHeight <= 0) return targetScrollTop;
            const naturalHeight = Math.max(0, scrollHeight - extraPaddingBottom);
            return Math.max(0, Math.ceil(targetScrollTop + clientHeight - naturalHeight));
        };

        const overlay = doc && typeof doc.getElementById === 'function'
            ? doc.getElementById('modal-overlay')
            : null;

        const stabilizeAncestorScroll = () => {
            if (modal && Number(modal.scrollTop || 0) !== 0) {
                modal.scrollTop = 0;
            }
            if (overlay && Number(overlay.scrollTop || 0) !== 0) {
                overlay.scrollTop = 0;
            }
            if (win && typeof win.scrollTo === 'function') {
                const sy = Number(win.scrollY || 0);
                const vvo = win.visualViewport && Number.isFinite(win.visualViewport.offsetTop)
                    ? win.visualViewport.offsetTop
                    : 0;
                if (sy !== 0 || vvo !== 0) {
                    try { win.scrollTo(0, 0); } catch (_) { }
                }
            }
        };

        const alignGroup = (group, { smooth = false } = {}) => {
            if (!group) return false;
            clearTimers();

            if (lockedHeight === null) {
                const pad = getBodyPadding(modalBody, win);
                basePaddingTop = pad.top;
                basePaddingBottom = pad.bottom;

                if (typeof modal.getBoundingClientRect === 'function' && modal.style) {
                    const modalRect = modal.getBoundingClientRect();
                    if (modalRect && modalRect.height > 0) {
                        lockedHeight = Math.round(modalRect.height);
                        modal.style.height = `${lockedHeight}px`;
                    }
                }
            }

            activeGroup = group;
            const targetScrollTop = computeTargetScrollTop(group);
            const neededExtra = computeNeededExtraPadding(targetScrollTop);

            if (neededExtra > extraPaddingBottom) {
                applyExtraPadding(neededExtra);
            }

            stabilizeAncestorScroll();
            scrollBodyTo(modalBody, targetScrollTop, smooth);

            if (neededExtra < extraPaddingBottom) {
                if (smooth) {
                    cleanupTimerId = setTimer(() => {
                        cleanupTimerId = null;
                        if (activeGroup === group) {
                            applyExtraPadding(neededExtra);
                        }
                    }, 350);
                } else {
                    applyExtraPadding(neededExtra);
                }
            }

            settleTimerId = setTimer(() => {
                settleTimerId = null;
                if (activeGroup !== group) return;
                stabilizeAncestorScroll();
                const refreshedTarget = computeTargetScrollTop(group);
                const refreshedExtra = computeNeededExtraPadding(refreshedTarget);
                if (refreshedExtra > extraPaddingBottom) {
                    applyExtraPadding(refreshedExtra);
                }
                if (Math.abs((modalBody.scrollTop || 0) - refreshedTarget) > 2) {
                    scrollBodyTo(modalBody, refreshedTarget, false);
                }
            }, 180);

            return true;
        };

        const returnToBase = ({ smooth = true } = {}) => {
            if (lockedHeight === null && extraPaddingBottom === 0 && !activeGroup && (modalBody.scrollTop || 0) <= 0) {
                return false;
            }
            clearTimers();
            activeGroup = null;

            if (!smooth) {
                scrollBodyTo(modalBody, 0, false);
                releaseLayoutLock();
                return true;
            }

            scrollBodyTo(modalBody, 0, true);
            const startedAt = Date.now();
            const pollRelease = () => {
                cleanupTimerId = null;
                if (activeGroup) return;
                if ((modalBody.scrollTop || 0) <= 1 || (Date.now() - startedAt) >= 550) {
                    scrollBodyTo(modalBody, 0, false);
                    releaseLayoutLock();
                    return;
                }
                cleanupTimerId = setTimer(pollRelease, 50);
            };
            cleanupTimerId = setTimer(pollRelease, 280);
            return true;
        };

        const scheduleFocusOutCheck = () => {
            if (resetTimerId !== null) clearTimer(resetTimerId);
            resetTimerId = setTimer(() => {
                resetTimerId = null;
                const active = doc && doc.activeElement;
                const nextGroup = getAlignableFormGroup(active, modal);
                if (nextGroup) {
                    if (nextGroup !== activeGroup) {
                        alignGroup(nextGroup, { smooth: false });
                    }
                    return;
                }
                returnToBase({ smooth: true });
            }, 40);
        };

        const flushDeferredAlign = () => {
            if (!deferredAlignGroup) return;
            const group = deferredAlignGroup;
            deferredAlignGroup = null;
            if (deferredAlignTimerId !== null) {
                clearTimer(deferredAlignTimerId);
                deferredAlignTimerId = null;
            }
            const active = doc && doc.activeElement;
            if (getAlignableFormGroup(active, modal) === group) {
                alignGroup(group, { smooth: false });
            }
        };

        modal.addEventListener('touchend', () => {
            inTouchEnd = true;
            if (touchEndTimerId !== null) clearTimer(touchEndTimerId);
            touchEndTimerId = setTimer(() => {
                touchEndTimerId = null;
                inTouchEnd = false;
            }, 60);
        }, { capture: true, passive: true });

        modal.addEventListener('mousedown', () => {
            inTouchEnd = false;
            if (touchEndTimerId !== null) {
                clearTimer(touchEndTimerId);
                touchEndTimerId = null;
            }
        }, true);

        modal.addEventListener('click', () => {
            inTouchEnd = false;
            flushDeferredAlign();
        }, true);

        modal.addEventListener('focusin', event => {
            const target = event && event.target;
            if (doc && doc.activeElement && doc.activeElement !== target) return;
            const group = getAlignableFormGroup(target, modal);
            if (group) {
                if (inTouchEnd) {
                    clearTimers();
                    deferredAlignGroup = group;
                    deferredAlignTimerId = setTimer(() => {
                        deferredAlignTimerId = null;
                        flushDeferredAlign();
                    }, 40);
                } else {
                    alignGroup(group, { smooth: false });
                }
            } else {
                scheduleFocusOutCheck();
            }
        }, true);

        modal.addEventListener('focusout', () => {
            scheduleFocusOutCheck();
        }, true);

        const controller = {
            align(el, opts) {
                const group = getAlignableFormGroup(el, modal);
                return group ? alignGroup(group, opts) : false;
            },
            realign(el, opts = { smooth: false }) {
                const group = getAlignableFormGroup(el, modal);
                return group ? alignGroup(group, opts) : false;
            },
            returnToBase(opts = { smooth: true }) {
                return returnToBase(opts);
            },
            reset() {
                clearTimers();
                inTouchEnd = false;
                if (touchEndTimerId !== null) {
                    clearTimer(touchEndTimerId);
                    touchEndTimerId = null;
                }
                stabilizeAncestorScroll();
                scrollBodyTo(modalBody, 0, false);
                releaseLayoutLock();
            }
        };

        focusScrollControllers.set(modal, controller);
        return true;
    }

    function resetFocusScroll(options = {}) {
        const doc = getDocument(options);
        const modal = options.modal ||
            (doc && typeof doc.getElementById === 'function' ? doc.getElementById('edit-modal') : null);
        const controller = modal && focusScrollControllers.get(modal);
        if (controller && typeof controller.reset === 'function') {
            controller.reset();
            return true;
        }
        return false;
    }

    return {
        getViewportHeight,
        getOpenDropdown,
        getActivePlainField,
        bindNonStickyNativePicker,
        pushHistoryState,
        ensureInteractionState,
        releaseInteractionState,
        clearSelection,
        handleViewportChange,
        startViewportWatch,
        stopViewportWatch,
        blurPickerOnReturn,
        bindVerticalTouchLock,
        bindOverlayTouchLock,
        bindStrictFieldTouchGuard,
        bindFocusScrollAlignment,
        resetFocusScroll
    };
})();
