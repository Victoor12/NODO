const usernameInput = document.getElementById('username');
const joinBtn       = document.getElementById('joinBtn');

function tryJoin() {
    const username = usernameInput.value.trim();

    if (!username) {
        // Shake para indicar un error de validación 
        usernameInput.classList.remove('shake');
        void usernameInput.offsetWidth; 
        usernameInput.classList.add('shake');
        usernameInput.focus();
        return;
    }

    // Registrar nombre de usuario para acceso entre páginas
    localStorage.setItem('nodoUser', username);

    // Nav a pantalla de chat
    window.location.href = './chat.html';
}

joinBtn.addEventListener('click', tryJoin);

// Permitir envío con Enter
usernameInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') tryJoin();
});
