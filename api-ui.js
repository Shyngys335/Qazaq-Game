/**
 * QAZAQ GAME — единая индикация запросов к REST API.
 * Показывает Loader во время запроса и Toast при сетевой ошибке.
 */
(() => {
    const loader = document.createElement('div');
    loader.id = 'qg-loader';
    loader.setAttribute('role', 'status');
    loader.setAttribute('aria-live', 'polite');
    loader.innerHTML = '<div class="qg-loader-card"><span class="qg-spinner" aria-hidden="true"></span><span>Загрузка...</span></div>';

    const toast = document.createElement('div');
    toast.id = 'qg-toast';
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');

    document.body.append(loader, toast);

    let activeRequests = 0;
    let toastTimer;

    function showLoader() {
        activeRequests += 1;
        loader.classList.add('is-visible');
    }

    function hideLoader() {
        activeRequests = Math.max(0, activeRequests - 1);
        if (activeRequests === 0) loader.classList.remove('is-visible');
    }

    function showToast(message, isError = true) {
        toast.textContent = message;
        toast.classList.toggle('is-error', isError);
        toast.classList.add('is-visible');
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 4500);
    }

    window.QazaqUI = { showToast };

    // После создания Render-сервиса вставьте его адрес ниже.
    // Локально оставьте пустую строку: запросы пойдут на localhost:3000.
    window.QAZAQ_API_URL = window.QAZAQ_API_URL || '';

    const originalFetch = window.fetch.bind(window);
    window.fetch = async (...args) => {
        const requestUrl = typeof args[0] === 'string'
            ? args[0]
            : (args[0] && args[0].url) || '';
        const isApiRequest = requestUrl.includes('/api/');
        if (!isApiRequest) return originalFetch(...args);

        const apiBase = window.QAZAQ_API_URL || '';
        if (apiBase && requestUrl.startsWith('/')) {
            args[0] = apiBase.replace(/\/$/, '') + requestUrl;
        } else if (apiBase && requestUrl.startsWith(window.location.origin + '/')) {
            args[0] = apiBase.replace(/\/$/, '') + requestUrl.slice(window.location.origin.length);
        }

        showLoader();
        try {
            return await originalFetch(...args);
        } catch (error) {
            showToast('Не удалось связаться с сервером. Проверьте подключение и убедитесь, что сервер запущен.');
            throw error;
        } finally {
            hideLoader();
        }
    };
})();
