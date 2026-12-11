document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const requestBtn = document.getElementById('request-btn');
    const pageInput = document.getElementById('page-request');
    const accessTypeToggle = document.getElementById('access-type-toggle');
    const cacheContainer = document.getElementById('cache-memory');
    const cacheHitsSpan = document.getElementById('cache-hits');
    const cacheMissesSpan = document.getElementById('cache-misses');
    const hitRateSpan = document.getElementById('hit-rate');
    const hitRateBar = document.getElementById('hit-rate-bar');
    const cacheEvictionsSpan = document.getElementById('cache-evictions');
    const totalRequestsLabel = document.getElementById('total-requests-label');
    const logContainer = document.getElementById('simulation-log');
    const logScrollContainer = document.getElementById('log-scroll-container');
    const sizeInput = document.getElementById('size-input');
    const sizeDecBtn = document.getElementById('size-dec-btn');
    const sizeIncBtn = document.getElementById('size-inc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const clearLogBtn = document.getElementById('clear-log-btn');
    const cacheSizeBadge = document.getElementById('cache-size-badge');
    const inputFeedback = document.getElementById('input-feedback');
    const decisionInsightText = document.getElementById('decision-insight-text');

    const policySelect = document.getElementById('policy-select');
    const mlModelWrapper = document.getElementById('ml-model-wrapper');
    const mlModelSelect = document.getElementById('ml-model-select');
    const mlModelButton = document.getElementById('ml-model-button');
    const mlModelMenu = document.getElementById('ml-model-menu');
    const mlModelText = document.getElementById('ml-model-text');
    const mlModelIcon = document.getElementById('ml-model-icon');
    const mlModelList = document.getElementById('ml-model-list');

    const traceInput = document.getElementById('trace-input');
    const runTraceBtn = document.getElementById('run-trace-btn');
    const presetTraceBtns = document.querySelectorAll('.preset-trace-btn');
    const logFilterBtns = document.querySelectorAll('.log-filter-btn');

    const serverStatusBadge = document.getElementById('server-status-badge');
    const serverStatusDot = document.getElementById('server-status-dot');
    const serverStatusText = document.getElementById('server-status-text');
    const serverStatusShort = document.getElementById('server-status-short');

    // --- Simulation State ---
    let CACHE_SIZE = clampSize(parseInt(sizeInput.value, 10) || 4);
    let cache = [];
    let cacheHistory = {};
    let hits = 0;
    let misses = 0;
    let evictions = 0;
    let stepCounter = 0;
    let isProcessing = false;
    let currentAccessType = 'READ';
    let currentLogFilter = 'all';

    sizeInput.value = CACHE_SIZE;

    function clampSize(val) {
        if (isNaN(val) || val < 2) return 2;
        if (val > 32) return 32;
        return val;
    }

    function showFeedback(message, isError = true) {
        if (!inputFeedback) return;
        if (!message) {
            inputFeedback.classList.add('hidden');
            inputFeedback.textContent = '';
            return;
        }
        inputFeedback.textContent = message;
        inputFeedback.classList.remove('hidden', 'text-rose-600', 'text-slate-600');
        inputFeedback.classList.add(isError ? 'text-rose-600' : 'text-slate-600');
    }

    // --- Backend Health & Model Discovery ---
    async function checkServerHealth() {
        try {
            const resp = await fetch('/api/models');
            if (!resp.ok) throw new Error('Health check failed');
            const data = await resp.json();
            const available = (data.models || []).filter(m => m.loaded);

            if (available.length > 0) {
                setServerStatus(true, `ML Online (${available.length} models)`);
                syncModelDropdown(available, data.default_model);
            } else {
                setServerStatus(false, 'No ML models loaded');
            }
        } catch {
            setServerStatus(false, 'Offline · LFU Fallback');
        }
    }

    function setServerStatus(online, label) {
        if (!serverStatusBadge) return;
        serverStatusBadge.classList.remove(
            'bg-slate-100', 'text-slate-600', 'border-slate-200',
            'bg-emerald-50', 'text-emerald-700', 'border-emerald-200',
            'bg-amber-50', 'text-amber-700', 'border-amber-200'
        );
        serverStatusDot.classList.remove('bg-slate-400', 'bg-emerald-500', 'bg-amber-500');

        if (online) {
            serverStatusBadge.classList.add('bg-emerald-50', 'text-emerald-700', 'border-emerald-200');
            serverStatusDot.classList.add('bg-emerald-500');
            serverStatusText.textContent = label;
            serverStatusShort.textContent = 'Online';
        } else {
            serverStatusBadge.classList.add('bg-amber-50', 'text-amber-700', 'border-amber-200');
            serverStatusDot.classList.add('bg-amber-500');
            serverStatusText.textContent = label;
            serverStatusShort.textContent = 'Fallback';
        }
    }

    function syncModelDropdown(models, defaultModel) {
        if (!mlModelSelect || !models.length) return;
        const previous = mlModelSelect.value;
        mlModelSelect.innerHTML = '';
        for (const m of models) {
            const opt = document.createElement('option');
            opt.value = m.id;
            opt.textContent = m.name;
            mlModelSelect.appendChild(opt);
        }
        const selectedId = models.some(m => m.id === previous)
            ? previous
            : (defaultModel && models.some(m => m.id === defaultModel) ? defaultModel : models[0].id);
        mlModelSelect.value = selectedId;

        if (mlModelList) {
            mlModelList.innerHTML = '';
            for (const m of models) {
                const li = document.createElement('li');
                const isSelected = m.id === selectedId;
                li.className = isSelected
                    ? 'cursor-pointer select-none relative py-2 pl-3.5 pr-9 bg-indigo-50 text-indigo-700 font-medium'
                    : 'text-slate-700 cursor-pointer select-none relative py-2 pl-3.5 pr-9 hover:bg-slate-50 hover:text-slate-900';
                li.dataset.value = m.id;
                li.setAttribute('role', 'option');
                li.setAttribute('aria-selected', isSelected ? 'true' : 'false');
                li.tabIndex = 0;

                const span = document.createElement('span');
                span.className = 'block truncate';
                span.textContent = m.name;
                li.appendChild(span);

                if (isSelected) {
                    mlModelText.textContent = m.name;
                    li.insertAdjacentHTML('beforeend', checkIconHTML);
                }

                li.addEventListener('click', () => selectMLModelOption(li));
                li.addEventListener('keydown', e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectMLModelOption(li);
                        mlModelButton?.focus();
                    }
                });
                mlModelList.appendChild(li);
            }
        }
    }

    function syncModelVisibility() {
        if (!mlModelWrapper || !policySelect) return;
        const isML = policySelect.value === 'ML_SERVER';
        mlModelWrapper.classList.toggle('opacity-50', !isML);
        mlModelSelect.disabled = !isML;
        if (mlModelButton) {
            mlModelButton.disabled = !isML;
        }
        if (!isML) {
            setMenuOpen(mlModelButton, mlModelMenu, mlModelIcon, false);
        }
    }

    // --- Core Request Processing ---
    async function processPageRequest(rawPageId, accessType = currentAccessType) {
        const pageId = String(rawPageId || '').trim().toUpperCase();
        if (!pageId) {
            showFeedback('Please enter a non-empty page identifier (e.g., A, B, or 12).');
            return false;
        }
        showFeedback('');
        clearHighlights();
        stepCounter++;

        if (cache.includes(pageId)) {
            hits++;
            logMessage(`HIT: Page "${pageId}" (${accessType}) served from cache.`, 'hit');
            updateHistory(pageId, accessType);
            highlightBlock(pageId, 'hit');
        } else {
            misses++;
            logMessage(`MISS: Page "${pageId}" (${accessType}) not in cache.`, 'miss');

            if (cache.length >= CACHE_SIZE) {
                const prediction = await predictEviction();
                const pageToEvict = prediction.evict;
                evictions++;

                const evictIndex = cache.indexOf(pageToEvict);
                if (evictIndex >= 0) {
                    highlightEvicted(pageToEvict);
                    logMessage(`EVICT: ${prediction.policyLabel} evicted "${pageToEvict}".`, 'evict');
                    cache[evictIndex] = pageId;
                } else {
                    const fallbackPage = cache[0];
                    highlightEvicted(fallbackPage);
                    logMessage(`WARN: Policy returned "${pageToEvict}"; evicted "${fallbackPage}" instead.`, 'evict');
                    cache[0] = pageId;
                }

                updateDecisionInsight(prediction, pageToEvict);
            } else {
                cache.push(pageId);
                logMessage(`LOAD: Inserted "${pageId}" into slot ${cache.length}.`, 'info');
            }

            updateHistory(pageId, accessType);
            renderCache();
            highlightBlock(pageId, 'miss');
        }

        updateStatistics();
        return true;
    }

    async function handleSingleRequest() {
        if (isProcessing) return;
        isProcessing = true;
        try {
            const ok = await processPageRequest(pageInput.value, currentAccessType);
            if (ok) {
                pageInput.value = '';
                pageInput.focus();
            }
        } finally {
            isProcessing = false;
        }
    }

    async function runSequenceTrace(rawTrace) {
        if (isProcessing) return;
        const items = String(rawTrace || '')
            .split(/[\s,;]+/)
            .map(s => s.trim())
            .filter(Boolean);

        if (items.length === 0) {
            showFeedback('Enter a comma- or space-separated sequence of page IDs to run a trace.');
            return;
        }
        if (items.length > 100) {
            showFeedback('Trace length is limited to 100 requests per batch.');
            return;
        }

        showFeedback(`Running trace (${items.length} requests)...`, false);
        isProcessing = true;
        setTraceControlsDisabled(true);

        try {
            for (const item of items) {
                await processPageRequest(item, currentAccessType);
                await new Promise(resolve => setTimeout(resolve, 140));
            }
            showFeedback(`Completed ${items.length}-request trace.`, false);
            setTimeout(() => showFeedback(''), 2500);
        } finally {
            setTraceControlsDisabled(false);
            isProcessing = false;
        }
    }

    function setTraceControlsDisabled(disabled) {
        requestBtn.disabled = disabled;
        runTraceBtn.disabled = disabled;
        presetTraceBtns.forEach(btn => {
            btn.disabled = disabled;
        });
    }

    // --- Eviction Policies ---
    async function predictEviction() {
        const policy = policySelect?.value || 'LRU';

        if (policy === 'LRU') {
            return { evict: evictLRU(), policyLabel: 'LRU', isML: false };
        }
        if (policy === 'MRU') {
            return { evict: evictMRU(), policyLabel: 'MRU', isML: false };
        }
        if (policy === 'LFU') {
            return { evict: evictLFU(false), policyLabel: 'LFU', isML: false };
        }

        if (policy === 'ML_SERVER') {
            const selectedModel = mlModelSelect?.value || 'random_forest';
            try {
                const pagesWithLast = cache.map(p => ({
                    page: p,
                    lastStep: cacheHistory[p]?.lastStep || 0,
                }));
                pagesWithLast.sort((a, b) => b.lastStep - a.lastStep);
                const recencyRankMap = {};
                pagesWithLast.forEach((obj, idx) => {
                    recencyRankMap[obj.page] = idx + 1;
                });

                const features = [];
                const pageIds = [];

                for (const pageId of cache) {
                    const stats = cacheHistory[pageId] || { frequency: 0, lastStep: stepCounter, accessType: 'READ' };
                    const last_access_time = Math.max(0, stepCounter - (stats.lastStep || stepCounter));
                    const access_count = stats.frequency || 0;
                    const recency_rank = recencyRankMap[pageId] || cache.length;
                    const access_type = stats.accessType === 'WRITE' ? 1 : 0;
                    const cache_item = encodeCacheItem(pageId);

                    features.push({
                        last_access_time,
                        access_count,
                        recency_rank,
                        access_type,
                        cache_item,
                    });
                    pageIds.push(pageId);
                }

                const resp = await fetch('/predict-evict', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ pages: features, pageIds, model: selectedModel }),
                });

                if (!resp.ok) {
                    const err = await resp.json().catch(() => ({}));
                    throw new Error(err.error || `Server error (${resp.status})`);
                }

                const data = await resp.json();
                if (!data || !data.evict) {
                    throw new Error('Server returned empty eviction prediction');
                }

                return {
                    evict: data.evict,
                    policyLabel: `ML (${data.model_name || selectedModel})`,
                    isML: true,
                    confidence: data.confidence,
                    scores: data.scores,
                };
            } catch (err) {
                logMessage(`WARN: ML prediction unavailable (${err.message}); fell back to LFU.`, 'evict');
                return { evict: evictLFU(true), policyLabel: 'LFU Fallback', isML: false };
            }
        }

        return { evict: evictLRU(), policyLabel: 'LRU', isML: false };
    }

    function encodeCacheItem(pageId) {
        const parsed = parseInt(pageId, 10);
        if (!isNaN(parsed) && String(parsed) === pageId) {
            return Math.abs(parsed) % 20;
        }
        let hash = 0;
        for (let i = 0; i < pageId.length; i++) {
            hash = (hash * 31 + pageId.charCodeAt(i)) >>> 0;
        }
        return hash % 20;
    }

    function evictLRU() {
        let pageToEvict = null;
        let oldest = Infinity;
        for (const p of cache) {
            const s = cacheHistory[p] || { lastStep: 0 };
            if (s.lastStep < oldest) {
                oldest = s.lastStep;
                pageToEvict = p;
            }
        }
        return pageToEvict || cache[0];
    }

    function evictMRU() {
        let pageToEvict = null;
        let newest = -Infinity;
        for (const p of cache) {
            const s = cacheHistory[p] || { lastStep: 0 };
            if (s.lastStep > newest) {
                newest = s.lastStep;
                pageToEvict = p;
            }
        }
        return pageToEvict || cache[0];
    }

    function evictLFU(logFallback = false) {
        if (!cache.length) return null;
        let pageToEvict = null;
        let lowestFreq = Infinity;
        let oldestStep = Infinity;

        for (const pageId of cache) {
            const stats = cacheHistory[pageId] || { frequency: 0, lastStep: 0 };
            if (stats.frequency < lowestFreq || (stats.frequency === lowestFreq && stats.lastStep < oldestStep)) {
                lowestFreq = stats.frequency;
                oldestStep = stats.lastStep;
                pageToEvict = pageId;
            }
        }
        if (logFallback && pageToEvict) {
            logMessage(`FALLBACK: LFU selected "${pageToEvict}" for eviction.`, 'evict');
        }
        return pageToEvict || cache[0];
    }

    function updateHistory(pageId, accessType) {
        if (!cacheHistory[pageId]) {
            cacheHistory[pageId] = { frequency: 0, lastStep: 0, accessType: 'READ' };
        }
        cacheHistory[pageId].frequency++;
        cacheHistory[pageId].lastStep = stepCounter;
        cacheHistory[pageId].accessType = accessType;
    }

    // --- UI Rendering ---
    function getRecencyRankMap() {
        const sorted = cache
            .map(p => ({ page: p, lastStep: cacheHistory[p]?.lastStep || 0 }))
            .sort((a, b) => b.lastStep - a.lastStep);
        const map = {};
        sorted.forEach((item, idx) => {
            map[item.page] = idx + 1;
        });
        return map;
    }

    function renderCache() {
        const recencyMap = getRecencyRankMap();
        cacheContainer.className = CACHE_SIZE > 16
            ? 'grid grid-cols-1 min-[340px]:grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2.5 sm:gap-3'
            : CACHE_SIZE > 8
                ? 'grid grid-cols-1 min-[340px]:grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3'
                : 'grid grid-cols-1 min-[340px]:grid-cols-2 sm:grid-cols-4 gap-3';
        cacheContainer.innerHTML = '';

        for (let i = 0; i < CACHE_SIZE; i++) {
            const slot = document.createElement('div');
            slot.dataset.index = i;
            const slotNumber = String(i + 1).padStart(2, '0');
            const pageId = cache[i];

            if (pageId) {
                slot.dataset.pageId = pageId;
                slot.className = 'cache-slot filled rounded-xl p-3 flex flex-col justify-between';

                const topRow = document.createElement('div');
                topRow.className = 'flex items-center justify-between text-[11px] font-mono text-slate-400';

                const slotLbl = document.createElement('span');
                slotLbl.textContent = `S${slotNumber}`;

                const recencyBadge = document.createElement('span');
                recencyBadge.className = 'px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold';
                recencyBadge.title = 'Recency rank (1 = most recent)';
                recencyBadge.textContent = `#${recencyMap[pageId] || '-'}`;

                topRow.append(slotLbl, recencyBadge);

                const centerId = document.createElement('div');
                centerId.className = 'page-id text-center my-1.5 font-mono';
                centerId.textContent = pageId;

                const stats = cacheHistory[pageId] || { frequency: 1, accessType: 'READ' };
                const bottomRow = document.createElement('div');
                bottomRow.className = 'flex items-center justify-between text-[11px] font-medium text-slate-500';

                const freqSpan = document.createElement('span');
                freqSpan.textContent = `${stats.frequency}× hit/ref`;

                const typeSpan = document.createElement('span');
                typeSpan.className = 'font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600';
                typeSpan.textContent = stats.accessType || 'READ';

                bottomRow.append(freqSpan, typeSpan);
                slot.append(topRow, centerId, bottomRow);
            } else {
                slot.className = 'cache-slot empty rounded-xl p-3 flex flex-col items-center justify-center text-center';
                const lbl = document.createElement('span');
                lbl.className = 'text-[11px] font-mono text-slate-400 mb-0.5';
                lbl.textContent = `SLOT ${slotNumber}`;
                const emptyText = document.createElement('span');
                emptyText.className = 'text-xs font-medium text-slate-500';
                emptyText.textContent = 'Empty';
                slot.append(lbl, emptyText);
            }

            cacheContainer.appendChild(slot);
        }

        if (cacheSizeBadge) {
            cacheSizeBadge.textContent = `${cache.length} / ${CACHE_SIZE} occupied`;
        }
    }

    function updateDecisionInsight(prediction, evictedPage) {
        if (!decisionInsightText) return;
        if (prediction.isML && prediction.scores) {
            const confPct = ((prediction.confidence || 0) * 100).toFixed(1);
            const scoreSummary = Object.entries(prediction.scores)
                .map(([pid, s]) => `${pid}: ${(s * 100).toFixed(0)}%`)
                .join(' · ');
            decisionInsightText.textContent =
                `Last eviction: ${prediction.policyLabel} chose "${evictedPage}" (${confPct}% eviction score). Candidates — ${scoreSummary}`;
        } else {
            decisionInsightText.textContent =
                `Last eviction: ${prediction.policyLabel} selected "${evictedPage}" for replacement.`;
        }
    }

    function updateStatistics() {
        const prevHits = cacheHitsSpan.textContent;
        const prevMisses = cacheMissesSpan.textContent;
        const prevEvictions = cacheEvictionsSpan.textContent;

        cacheHitsSpan.textContent = hits;
        cacheMissesSpan.textContent = misses;
        cacheEvictionsSpan.textContent = evictions;

        const total = hits + misses;
        const rate = total === 0 ? 0 : (hits / total) * 100;
        const newRate = `${rate.toFixed(1)}%`;
        const prevRate = hitRateSpan.textContent;
        hitRateSpan.textContent = newRate;

        if (hitRateBar) {
            hitRateBar.style.width = `${rate.toFixed(1)}%`;
        }
        if (totalRequestsLabel) {
            totalRequestsLabel.textContent = `${total} request${total === 1 ? '' : 's'}`;
        }

        if (prevHits !== String(hits)) animateValue(cacheHitsSpan);
        if (prevMisses !== String(misses)) animateValue(cacheMissesSpan);
        if (prevEvictions !== String(evictions)) animateValue(cacheEvictionsSpan);
        if (prevRate !== newRate) animateValue(hitRateSpan);
    }

    function animateValue(element) {
        element.classList.remove('value-updated');
        void element.offsetWidth;
        element.classList.add('value-updated');
    }

    function logMessage(message, type = 'info') {
        const emptyState = document.getElementById('log-empty-state');
        if (emptyState) {
            emptyState.remove();
        }

        const entry = document.createElement('div');
        entry.className = 'log-entry';
        entry.dataset.logType = type;

        const timeSpan = document.createElement('span');
        timeSpan.className = 'log-time';
        timeSpan.textContent = new Date().toLocaleTimeString([], { hour12: false });

        const badge = document.createElement('span');
        badge.className = `log-badge log-badge-${type}`;
        badge.textContent = type.toUpperCase();

        const msgSpan = document.createElement('span');
        msgSpan.className = 'log-text';
        msgSpan.textContent = message;

        entry.append(timeSpan, badge, msgSpan);

        if (currentLogFilter !== 'all' && currentLogFilter !== type) {
            entry.classList.add('hidden');
        }

        logContainer.appendChild(entry);
        if (logScrollContainer) {
            logScrollContainer.scrollTop = logScrollContainer.scrollHeight;
        }
    }

    function applyLogFilter(filter) {
        currentLogFilter = filter;
        logFilterBtns.forEach(btn => {
            const active = btn.dataset.filter === filter;
            btn.classList.toggle('bg-white', active);
            btn.classList.toggle('text-slate-900', active);
            btn.classList.toggle('shadow-sm', active);
            btn.classList.toggle('text-slate-600', !active);
        });

        logContainer.querySelectorAll('.log-entry').forEach(entry => {
            const matches = filter === 'all' || entry.dataset.logType === filter;
            entry.classList.toggle('hidden', !matches);
        });
    }

    function clearLog() {
        logContainer.innerHTML = `
            <div id="log-empty-state" class="text-slate-500 text-xs flex items-center gap-2 py-4 justify-center text-center">
                <span class="w-2 h-2 rounded-full bg-indigo-500"></span>
                <span>Log cleared. Submit a request to continue.</span>
            </div>
        `;
    }

    function findSlotByPageId(pageId) {
        const slots = cacheContainer.querySelectorAll('.cache-slot[data-page-id]');
        for (const slot of slots) {
            if (slot.dataset.pageId === pageId) return slot;
        }
        return null;
    }

    function highlightBlock(pageId, type) {
        const block = findSlotByPageId(pageId);
        if (block) {
            block.classList.add(type === 'hit' ? 'highlight-hit' : 'highlight-miss');
        }
    }

    function highlightEvicted(pageId) {
        const block = findSlotByPageId(pageId);
        if (block) {
            block.classList.add('highlight-evict');
        }
    }

    function clearHighlights() {
        cacheContainer.querySelectorAll('.cache-slot').forEach(block => {
            block.classList.remove('highlight-hit', 'highlight-miss', 'highlight-evict');
        });
    }

    function resetSimulation(reasonMessage) {
        cache = [];
        cacheHistory = {};
        hits = 0;
        misses = 0;
        evictions = 0;
        stepCounter = 0;
        updateStatistics();
        renderCache();
        if (decisionInsightText) {
            decisionInsightText.textContent =
                'Submit page requests or run a sample trace to observe live cache slot allocation and eviction decisions.';
        }
        if (reasonMessage) {
            logMessage(reasonMessage, 'info');
        }
    }

    function applyNewCacheSize(rawSize) {
        const newSize = clampSize(parseInt(rawSize, 10));
        sizeInput.value = newSize;

        if (newSize !== CACHE_SIZE) {
            CACHE_SIZE = newSize;
            resetSimulation(`Cache capacity updated to ${CACHE_SIZE} slots. Simulation reset.`);
        }
    }

    // --- Shared Custom Dropdown Helpers (Accessible) ---
    const checkIconHTML = `<span class="check-icon text-indigo-600 absolute inset-y-0 right-0 flex items-center pr-3">
        <svg class="h-4 w-4" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"></path></svg>
    </span>`;

    function setMenuOpen(button, menu, icon, open) {
        if (!button || !menu || !icon) return;
        if (open) {
            menu.classList.replace('opacity-0', 'opacity-100');
            menu.classList.replace('invisible', 'visible');
            menu.classList.replace('scale-95', 'scale-100');
            icon.classList.add('rotate-180');
            button.setAttribute('aria-expanded', 'true');
        } else {
            menu.classList.replace('opacity-100', 'opacity-0');
            menu.classList.replace('visible', 'invisible');
            menu.classList.replace('scale-100', 'scale-95');
            icon.classList.remove('rotate-180');
            button.setAttribute('aria-expanded', 'false');
        }
    }

    function applyOptionSelection(options, selectedOption, hiddenSelect, labelElement) {
        const value = selectedOption.dataset.value;
        const text = selectedOption.querySelector('span').textContent;
        labelElement.textContent = text;
        hiddenSelect.value = value;

        options.forEach(opt => {
            opt.classList.remove('bg-indigo-50', 'text-indigo-700', 'font-medium');
            opt.classList.add('text-slate-700');
            opt.setAttribute('aria-selected', 'false');
            const existingCheck = opt.querySelector('.check-icon');
            if (existingCheck) existingCheck.remove();
        });

        selectedOption.classList.remove('text-slate-700');
        selectedOption.classList.add('bg-indigo-50', 'text-indigo-700', 'font-medium');
        selectedOption.setAttribute('aria-selected', 'true');
        selectedOption.insertAdjacentHTML('beforeend', checkIconHTML);
        return text;
    }

    const customSelectButton = document.getElementById('custom-select-button');
    const customSelectMenu = document.getElementById('custom-select-menu');
    const customSelectText = document.getElementById('custom-select-text');
    const customSelectIcon = document.getElementById('custom-select-icon');
    const dropdownOptions = customSelectMenu.querySelectorAll('li');

    function selectPolicyOption(option) {
        const text = applyOptionSelection(dropdownOptions, option, policySelect, customSelectText);
        syncModelVisibility();
        setMenuOpen(customSelectButton, customSelectMenu, customSelectIcon, false);
        logMessage(`Policy switched to ${text}.`, 'info');
    }

    function selectMLModelOption(option) {
        const options = mlModelList ? mlModelList.querySelectorAll('li') : [];
        const text = applyOptionSelection(options, option, mlModelSelect, mlModelText);
        setMenuOpen(mlModelButton, mlModelMenu, mlModelIcon, false);
        logMessage(`Active ML model switched to ${text}.`, 'info');
    }

    customSelectButton.addEventListener('click', () => {
        const isOpen = customSelectMenu.classList.contains('opacity-100');
        setMenuOpen(mlModelButton, mlModelMenu, mlModelIcon, false);
        setMenuOpen(customSelectButton, customSelectMenu, customSelectIcon, !isOpen);
    });

    if (mlModelButton) {
        mlModelButton.addEventListener('click', () => {
            if (mlModelButton.disabled) return;
            const isOpen = mlModelMenu.classList.contains('opacity-100');
            setMenuOpen(customSelectButton, customSelectMenu, customSelectIcon, false);
            setMenuOpen(mlModelButton, mlModelMenu, mlModelIcon, !isOpen);
        });
    }

    dropdownOptions.forEach(option => {
        option.addEventListener('click', () => selectPolicyOption(option));
        option.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                selectPolicyOption(option);
                customSelectButton.focus();
            }
        });
    });

    if (mlModelList) {
        mlModelList.querySelectorAll('li').forEach(option => {
            option.addEventListener('click', () => selectMLModelOption(option));
            option.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectMLModelOption(option);
                    mlModelButton?.focus();
                }
            });
        });
    }

    document.addEventListener('click', e => {
        if (!customSelectButton.contains(e.target) && !customSelectMenu.contains(e.target)) {
            setMenuOpen(customSelectButton, customSelectMenu, customSelectIcon, false);
        }
        if (mlModelButton && mlModelMenu && !mlModelButton.contains(e.target) && !mlModelMenu.contains(e.target)) {
            setMenuOpen(mlModelButton, mlModelMenu, mlModelIcon, false);
        }
    });

    // --- Event Listeners ---
    requestBtn.addEventListener('click', handleSingleRequest);
    pageInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSingleRequest();
        }
    });

    accessTypeToggle.addEventListener('click', () => {
        currentAccessType = currentAccessType === 'READ' ? 'WRITE' : 'READ';
        accessTypeToggle.dataset.access = currentAccessType;
        accessTypeToggle.textContent = currentAccessType;
        accessTypeToggle.classList.toggle('text-indigo-700', currentAccessType === 'WRITE');
        accessTypeToggle.classList.toggle('bg-indigo-50', currentAccessType === 'WRITE');
        accessTypeToggle.classList.toggle('text-slate-700', currentAccessType === 'READ');
        accessTypeToggle.classList.toggle('bg-slate-50', currentAccessType === 'READ');
    });

    sizeInput.addEventListener('change', e => applyNewCacheSize(e.target.value));
    sizeDecBtn.addEventListener('click', () => applyNewCacheSize(CACHE_SIZE - 1));
    sizeIncBtn.addEventListener('click', () => applyNewCacheSize(CACHE_SIZE + 1));

    resetBtn.addEventListener('click', () => {
        showFeedback('');
        resetSimulation('Simulation reset by user.');
    });

    clearLogBtn.addEventListener('click', clearLog);
    logFilterBtns.forEach(btn => {
        btn.addEventListener('click', () => applyLogFilter(btn.dataset.filter));
    });

    runTraceBtn.addEventListener('click', () => runSequenceTrace(traceInput.value));
    traceInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            e.preventDefault();
            runSequenceTrace(traceInput.value);
        }
    });

    presetTraceBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const seq = btn.dataset.trace || '';
            traceInput.value = seq;
            runSequenceTrace(seq);
        });
    });

    mlModelSelect.addEventListener('change', () => {
        const label = mlModelSelect.options[mlModelSelect.selectedIndex]?.text || mlModelSelect.value;
        logMessage(`Active ML model switched to ${label}.`, 'info');
    });

    // --- Research Paper Modal ---
    const viewPaperBtns = [
        document.getElementById('view-paper-btn'),
        document.getElementById('view-paper-card-btn'),
    ].filter(Boolean);
    const paperModal = document.getElementById('paper-modal');
    const paperModalContent = document.getElementById('paper-modal-content');
    const paperModalBackdrop = document.getElementById('paper-modal-backdrop');
    const closePaperBtn = document.getElementById('close-paper-btn');
    const paperPdfFrame = document.getElementById('paper-pdf-frame');

    function openPaperModal() {
        if (!paperModal) return;
        if (paperPdfFrame && !paperPdfFrame.getAttribute('src')) {
            paperPdfFrame.setAttribute('src', paperPdfFrame.dataset.src || 'IntelligentCacheReplacementUsingML.pdf');
        }
        paperModal.classList.remove('hidden');
        setTimeout(() => {
            paperModal.classList.remove('opacity-0');
            if (paperModalContent) {
                paperModalContent.classList.remove('scale-95');
                paperModalContent.classList.add('scale-100');
            }
            if (closePaperBtn) closePaperBtn.focus();
        }, 10);
    }

    function closePaperModal() {
        if (!paperModal || paperModal.classList.contains('hidden')) return;
        paperModal.classList.add('opacity-0');
        if (paperModalContent) {
            paperModalContent.classList.remove('scale-100');
            paperModalContent.classList.add('scale-95');
        }
        setTimeout(() => {
            paperModal.classList.add('hidden');
        }, 200);
    }

    viewPaperBtns.forEach(btn => btn.addEventListener('click', openPaperModal));
    if (closePaperBtn) closePaperBtn.addEventListener('click', closePaperModal);
    if (paperModalBackdrop) paperModalBackdrop.addEventListener('click', closePaperModal);

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            setMenuOpen(customSelectButton, customSelectMenu, customSelectIcon, false);
            setMenuOpen(mlModelButton, mlModelMenu, mlModelIcon, false);
            closePaperModal();
        }
    });

    // --- Initialize ---
    renderCache();
    updateStatistics();
    syncModelVisibility();
    checkServerHealth();
});
