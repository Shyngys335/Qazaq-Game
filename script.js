
/* =========================
   ПОИСК ИГР
========================= */

const searchInput = document.getElementById("searchInput");
const gamesList = document.getElementById("gamesList");

if (searchInput && gamesList) {
    const gameCards = gamesList.querySelectorAll(".game-card");

    searchInput.addEventListener("input", function () {
        const searchText = searchInput.value.toLowerCase().trim();

        gameCards.forEach(function (card) {
            const heading = card.querySelector("h3");
            const gameName = heading ? heading.textContent.toLowerCase() : "";

            card.style.display = gameName.includes(searchText) ? "" : "none";
        });
    });
}


/* =========================
   РЕГИСТРАЦИЯ
========================= */

const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const username = document.getElementById("registerName").value.trim();
        const email = document.getElementById("registerEmail").value.trim();
        const password = document.getElementById("registerPassword").value;
        const passwordRepeat = document.getElementById("registerPasswordRepeat").value;

        if (password !== passwordRepeat) {
            alert("Пароли не совпадают.");
            return;
        }

        if (password.length < 8) {
            alert("Пароль должен содержать минимум 8 символов.");
            return;
        }

        try {
            const response = await fetch("/api/register", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({ username, email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Ошибка регистрации");
            }

            alert(data.message || "Регистрация прошла успешно!");
            registerForm.reset();

            const params = new URLSearchParams(window.location.search);
            const next = params.get("next");
            const allowedPages = ["feedback.html", "profile.html"];

            const loginUrl = allowedPages.includes(next)
                ? "/login.html?next=" + encodeURIComponent(next)
                : "/login.html";

            window.location.href = loginUrl;

        } catch (error) {
            alert("Не удалось зарегистрироваться: " + error.message);
        }
    });
}


/* =========================
   ВХОД
========================= */

const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;

        try {
            const response = await fetch("/api/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Не удалось войти");
            }

            const params = new URLSearchParams(window.location.search);
            const next = params.get("next");
            const allowedPages = ["feedback.html", "profile.html"];

            window.location.href = allowedPages.includes(next)
                ? "/" + next
                : "/profile.html";

        } catch (error) {
            alert("Ошибка входа: " + error.message);
        }
    });
}


/* =========================
   ОБРАТНАЯ СВЯЗЬ
========================= */

const feedbackForm = document.getElementById("feedbackForm");

if (feedbackForm) {
    const feedbackUser = document.getElementById("feedbackUser");
    const feedbackStatus = document.getElementById("feedbackStatus");

    async function checkFeedbackAccess() {
        try {
            const response = await fetch("/api/me", {
                credentials: "include"
            });

            if (response.status === 401) {
                window.location.replace("/login.html?next=feedback.html");
                return;
            }

            if (!response.ok) {
                throw new Error("Не удалось проверить авторизацию");
            }

            const data = await response.json();
            const user = data.user || data;

            if (feedbackUser) {
                feedbackUser.textContent =
                    "Вы вошли как " + (user.Username || user.username || "пользователь");
            }

            feedbackForm.hidden = false;

        } catch (error) {
            if (feedbackUser) {
                feedbackUser.textContent =
                    "Не удалось проверить вход. Попробуйте обновить страницу.";
            }

            console.error("Ошибка обратной связи:", error);
        }
    }

    feedbackForm.hidden = true;
    checkFeedbackAccess();

    feedbackForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const message = document.getElementById("feedbackMessage").value.trim();

        if (!message) {
            if (feedbackStatus) {
                feedbackStatus.textContent = "Введите сообщение.";
            }
            return;
        }

        try {
            const formData = new FormData(feedbackForm);

            const response = await fetch("/api/feedback", {
                method: "POST",
                credentials: "include",
                body: formData
            });

            const data = await response.json();

            if (!response.ok) {
                if (response.status === 401) {
                    window.location.replace("/login.html?next=feedback.html");
                    return;
                }

                throw new Error(data.error || "Ошибка отправки");
            }

            if (feedbackStatus) {
                feedbackStatus.textContent =
                    data.message || "Сообщение отправлено!";
            }

            feedbackForm.reset();
            const preview = document.getElementById("feedbackPreview");
            const imageLabel = document.getElementById("feedbackImageLabel");
            if (preview) {
                preview.hidden = true;
                preview.removeAttribute("src");
            }
            if (imageLabel) imageLabel.textContent = "Выбрать изображение";

        } catch (error) {
            if (feedbackStatus) {
                feedbackStatus.textContent = error.message;
            }
        }
    });
}


/* =========================
   ЛИЧНЫЙ КАБИНЕТ
========================= */

const profileStatus = document.getElementById("profileStatus");

if (profileStatus) {
    const guestActions = document.getElementById("guestActions");
    const userProfile = document.getElementById("userProfile");
    const profileName = document.getElementById("profileName");
    const profileEmail = document.getElementById("profileEmail");
    const profileAvatar = document.getElementById("profileAvatar");

    // Скрываем оба блока до проверки авторизации.
    if (guestActions) guestActions.hidden = true;
    if (userProfile) userProfile.hidden = true;

    async function loadProfileSuggestions() {
        const container = document.getElementById("profileSuggestions");
        if (!container) return;

        try {
            const response = await fetch("/api/my-feedback", {
                credentials: "include"
            });

            if (!response.ok) throw new Error("Не удалось загрузить предложения");

            const suggestions = await response.json();
            container.replaceChildren();

            if (!suggestions.length) {
                const empty = document.createElement("p");
                empty.className = "profile-suggestions-empty";
                empty.textContent = "У вас пока нет отправленных предложений.";
                container.appendChild(empty);
                return;
            }

            suggestions.forEach(function (suggestion) {
                const card = document.createElement("div");
                card.className = "profile-suggestion-card";

                const imagePath = suggestion.ImagePath || suggestion.imagePath;
                let icon;
                if (imagePath) {
                    icon = document.createElement("img");
                    icon.className = "profile-suggestion-image";
                    icon.src = imagePath;
                    icon.alt = "Фотография к предложению";
                } else {
                    icon = document.createElement("div");
                    icon.className = "suggestion-placeholder";
                    icon.textContent = "QG";
                }

                const textBlock = document.createElement("div");
                textBlock.className = "profile-card-text";

                const title = document.createElement("h3");
                title.textContent = "Ваше предложение";

                const message = document.createElement("p");
                message.className = "profile-suggestion-message";
                message.textContent = suggestion.Message || suggestion.message || "Без текста";

                const statusText = suggestion.Status || suggestion.status || "На рассмотрении";
                const status = document.createElement("span");
                status.className = "suggestion-status " + (
                    statusText === "Одобрено" ? "approved" :
                    statusText === "Отклонено" ? "rejected" : "pending"
                );
                status.textContent = statusText;

                textBlock.append(title, message);
                card.append(icon, textBlock, status);
                container.appendChild(card);
            });
        } catch (error) {
            container.textContent = "Не удалось загрузить ваши предложения.";
            console.error("Ошибка загрузки предложений:", error);
        }
    }

    async function loadProfileProgress() {
        const container = document.getElementById("profileProgress");
        if (!container) return;

        try {
            const response = await fetch("/api/my-progress", {
                credentials: "include"
            });
            if (!response.ok) throw new Error("Не удалось загрузить прогресс статей");

            const articles = await response.json();
            container.replaceChildren();

            if (!articles.length) {
                const empty = document.createElement("p");
                empty.className = "profile-suggestions-empty";
                empty.textContent = "Статьи пока не найдены.";
                container.appendChild(empty);
                return;
            }

            articles.forEach(function (article) {
                const card = document.createElement("div");
                card.className = "profile-game-card";

                const image = document.createElement("img");
                image.src = article.ImagePath || "images/logo.png";
                image.alt = article.GameName || "Статья";
                image.onerror = function () { image.style.display = "none"; };

                const textBlock = document.createElement("div");
                textBlock.className = "profile-card-text";
                const title = document.createElement("h3");
                title.textContent = article.GameName;
                const description = document.createElement("p");
                description.textContent = article.Description || "Статья об игре";
                textBlock.append(title, description);

                const statusText = article.Status || "Не начато";
                const status = document.createElement("span");
                status.className = "profile-tag " + (
                    statusText === "Прочитано" ? "progress-read" :
                    statusText === "Изучается" ? "progress-learning" : "progress-new"
                );
                status.textContent = statusText;

                card.append(image, textBlock, status);
                container.appendChild(card);
            });
        } catch (error) {
            container.textContent = "Не удалось загрузить статусы статей.";
            console.error("Ошибка загрузки прогресса:", error);
        }
    }

    async function loadProfile() {
        try {
            const response = await fetch("/api/me", {
                credentials: "include"
            });

            // Гость: показываем кнопки входа и регистрации.
            if (response.status === 401) {
                profileStatus.textContent = "Вы ещё не вошли в аккаунт.";

                if (guestActions) guestActions.hidden = false;
                if (userProfile) userProfile.hidden = true;

                if (profileName) profileName.textContent = "Мой профиль";
                if (profileEmail) profileEmail.textContent = "";
                if (profileAvatar) profileAvatar.textContent = "QG";

                return;
            }

            if (!response.ok) {
                throw new Error("Ошибка загрузки профиля");
            }

            const data = await response.json();
            const user = data.user || data;

            const username = user.Username || user.username;
            const email = user.Email || user.email;

            if (!username || !email) {
                throw new Error("Сервер не вернул имя или email пользователя");
            }

            if (profileName) profileName.textContent = username;
            if (profileEmail) profileEmail.textContent = email;

            // Показываем первую букву имени.
            if (profileAvatar) {
                profileAvatar.textContent = username.charAt(0).toUpperCase();
            }

            // Авторизован: гостевые кнопки скрыты.
            if (guestActions) guestActions.hidden = true;
            if (userProfile) userProfile.hidden = false;

            profileStatus.textContent = "Вы успешно вошли!";

            // Загружаем реальные предложения текущего пользователя.
            await loadProfileSuggestions();
            await loadProfileProgress();

            document.querySelectorAll(
                "#profileIcon, .profile-icon, [data-profile-icon]"
            ).forEach(function (icon) {
                icon.textContent = username.charAt(0).toUpperCase();
                icon.setAttribute("aria-label", "Профиль: " + username);
            });

        } catch (error) {
            profileStatus.textContent =
                "Не удалось загрузить профиль. Проверьте работу сервера.";

            console.error("Ошибка загрузки профиля:", error);
        }
    }

    loadProfile();

    const logoutButton = document.getElementById("logoutButton");

    if (logoutButton) {
        logoutButton.addEventListener("click", async function () {
            try {
                const response = await fetch("/api/logout", {
                    method: "POST",
                    credentials: "include"
                });

                if (!response.ok) {
                    throw new Error("Не удалось выйти из аккаунта");
                }

                window.location.reload();

            } catch (error) {
                alert("Ошибка выхода: " + error.message);
            }
        });
    }
}


/* =========================
   АВТОМАТИЧЕСКИЙ ПРОГРЕСС СТАТЕЙ
   При открытии страницы: «Изучается».
   При прокрутке до конца: «Прочитано».
========================= */

(function trackArticleProgress() {
    const gamePage = document.querySelector("main.game-page[data-game-name]");
    if (!gamePage) return;

    const gameName = gamePage.dataset.gameName;
    let completed = false;

    async function sendProgress(endpoint) {
        const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ gameName })
        });

        if (response.status === 401) return false;
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || "Не удалось сохранить прогресс");
        }
        return true;
    }

    sendProgress("/api/progress/start").catch(function (error) {
        console.error("Ошибка начала изучения статьи:", error);
    });

    function checkArticleEnd() {
        if (completed) return;
        const distanceToBottom = document.documentElement.scrollHeight -
            (window.scrollY + window.innerHeight);

        if (distanceToBottom <= 100) {
            completed = true;
            sendProgress("/api/progress/complete").catch(function (error) {
                completed = false;
                console.error("Ошибка завершения статьи:", error);
            });
        }
    }

    window.addEventListener("scroll", checkArticleEnd, { passive: true });
    window.addEventListener("resize", checkArticleEnd);
})();


/* =========================
   БУРГЕР-МЕНЮ
========================= */

(function () {
    const button = document.getElementById("menuToggle");
    const menu = document.getElementById("mainNavigation");

    if (!button || !menu) {
        return;
    }

    function closeMenu() {
        menu.classList.remove("is-open");
        button.classList.remove("active");

        button.setAttribute("aria-expanded", "false");
        button.setAttribute("aria-label", "Открыть меню");
    }

    button.addEventListener("click", function (event) {
        event.preventDefault();

        const isOpen = !menu.classList.contains("is-open");

        menu.classList.toggle("is-open", isOpen);
        button.classList.toggle("active", isOpen);

        button.setAttribute("aria-expanded", String(isOpen));
        button.setAttribute(
            "aria-label",
            isOpen ? "Закрыть меню" : "Открыть меню"
        );
    });

    menu.querySelectorAll("a").forEach(function (link) {
        link.addEventListener("click", closeMenu);
    });

    document.addEventListener("click", function (event) {
        if (!menu.contains(event.target) && !button.contains(event.target)) {
            closeMenu();
        }
    });

    window.addEventListener("resize", function () {
        if (window.innerWidth > 768) {
            closeMenu();
        }
    });
})();
