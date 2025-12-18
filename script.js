// --- STORAGE KEYS ---
const DB_KEY = 'mathFight_questions_v2';
const SESSION_KEY = 'mathFight_session_v2';

// --- GLOBAL VARIABLES ---
let questionsDB = [];
let gameState = {
    isActive: false, // идет ли игра прямо сейчас?
    redHP: 100,
    blueHP: 100,
    turn: 'red',
    redName: "Red",
    blueName: "Blue",
    redSkin: "🥷",
    blueSkin: "🏴‍☠️",
    questionsPool: [],
    currentQuestion: null,
    isProcessing: false,
    timeLeft: 20
};
let timerInterval = null;
let editingIndex = -1;

// --- DOM ELEMENTS ---
const ui = {
    startScreen: document.getElementById('start-screen'),
    gameArena: document.getElementById('game-arena'),
    gameOverScreen: document.getElementById('game-over'),
    editorScreen: document.getElementById('editor-screen'),
    
    redNameInput: document.getElementById('red-name-input'),
    blueNameInput: document.getElementById('blue-name-input'),
    redSkinSelect: document.getElementById('red-skin-select'),
    blueSkinSelect: document.getElementById('blue-skin-select'),
    
    startBtn: document.getElementById('start-btn'),
    restartBtn: document.getElementById('restart-btn'),
    editorOpenBtn: document.getElementById('editor-open-btn'),
    editorCloseBtn: document.getElementById('close-editor-btn'),
    resetDbBtn: document.getElementById('reset-db-btn'),
    forceEndBtn: document.getElementById('force-end-btn'),

    editorList: document.getElementById('editor-list'),
    addNewBtn: document.getElementById('add-new-btn'),
    saveQBtn: document.getElementById('save-q-btn'),
    deleteQBtn: document.getElementById('delete-q-btn'),
    
    editInputs: {
        q: document.getElementById('edit-q-text'),
        o0: document.getElementById('edit-opt-0'),
        o1: document.getElementById('edit-opt-1'),
        o2: document.getElementById('edit-opt-2'),
        o3: document.getElementById('edit-opt-3'),
        correct: document.getElementById('edit-correct'),
        level: document.getElementById('edit-level'),
        dmg: document.getElementById('edit-damage'),
        topic: document.getElementById('edit-topic'),
    },

    redFighter: document.getElementById('red-fighter'),
    blueFighter: document.getElementById('blue-fighter'),
    redAvatar: document.getElementById('red-avatar'),
    blueAvatar: document.getElementById('blue-avatar'),
    redNameDisplay: document.getElementById('red-name-display'),
    blueNameDisplay: document.getElementById('blue-name-display'),
    redHpBar: document.getElementById('red-hp'),
    blueHpBar: document.getElementById('blue-hp'),
    
    timerDisplay: document.getElementById('timer-display'),
    turnText: document.getElementById('turn-indicator'),
    questionText: document.getElementById('question-text'),
    optionsContainer: document.getElementById('options-container'),
    diffBadge: document.getElementById('difficulty-badge'),
    winnerText: document.getElementById('winner-text'),
    endReason: document.getElementById('end-reason')
};

// --- INITIALIZATION ---

function init() {
    loadQuestionsDB();
    checkSession(); // Проверяем, была ли незаконченная игра
}

function loadQuestionsDB() {
    const saved = localStorage.getItem(DB_KEY);
    if (saved) {
        questionsDB = JSON.parse(saved);
    } else {
        questionsDB = JSON.parse(JSON.stringify(defaultQuestions));
    }
}

function checkSession() {
    const savedSession = localStorage.getItem(SESSION_KEY);
    if (savedSession) {
        gameState = JSON.parse(savedSession);
        if(gameState.isActive) {
            restoreGame();
        }
    }
}

function saveSession() {
    localStorage.setItem(SESSION_KEY, JSON.stringify(gameState));
}

function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    gameState.isActive = false;
}

// --- GAME FLOW ---

function startGame() {
    if(questionsDB.length === 0) {
        alert("Database is empty! Add questions.");
        return;
    }

    // Setup new state
    gameState.isActive = true;
    gameState.redName = ui.redNameInput.value || "Red";
    gameState.blueName = ui.blueNameInput.value || "Blue";
    gameState.redSkin = ui.redSkinSelect.value;
    gameState.blueSkin = ui.blueSkinSelect.value;
    gameState.redHP = 100;
    gameState.blueHP = 100;
    gameState.turn = Math.random() < 0.5 ? 'red' : 'blue';
    gameState.questionsPool = JSON.parse(JSON.stringify(questionsDB)); // Clone DB
    
    saveSession(); // INITIAL SAVE
    restoreGame(); // Use generic render function
}

function restoreGame() {
    // Hide menus
    ui.startScreen.classList.add('hidden');
    ui.gameOverScreen.classList.add('hidden');
    ui.gameArena.classList.remove('hidden');

    // Restore Visuals
    ui.redNameDisplay.textContent = gameState.redName;
    ui.blueNameDisplay.textContent = gameState.blueName;
    ui.redAvatar.textContent = gameState.redSkin;
    ui.blueAvatar.textContent = gameState.blueSkin;
    updateHPBars();
    
    // Start Logic
    nextTurn(false); // false = don't swap turn immediately, just render
}

function nextTurn(swap = true) {
    gameState.isProcessing = false;

    if (gameState.questionsPool.length === 0) {
        endGame("No questions left!");
        return;
    }

    if (swap) {
        gameState.turn = gameState.turn === 'red' ? 'blue' : 'red';
    }

    saveSession(); // Save turn state
    updateVisuals();
    generateQuestion();
    resetTimer();
}

function updateVisuals() {
    document.body.className = gameState.turn === 'red' ? 'turn-red' : 'turn-blue';
    
    if (gameState.turn === 'red') {
        ui.turnText.textContent = `${gameState.redName}'s Turn!`;
        ui.turnText.style.color = 'gold';
    } else {
        ui.turnText.textContent = `${gameState.blueName}'s Turn!`;
        ui.turnText.style.color = 'gold';
    }
}

function generateQuestion() {
    // Pick random question from POOL
    const randomIndex = Math.floor(Math.random() * gameState.questionsPool.length);
    gameState.currentQuestion = gameState.questionsPool.splice(randomIndex, 1)[0];
    
    saveSession(); // Save that question is removed from pool

    // Render
    const q = gameState.currentQuestion;
    ui.questionText.textContent = `[${q.topic}] ${q.q}`;
    ui.diffBadge.textContent = `${q.level.toUpperCase()} (${q.damage} dmg)`;
    
    ui.optionsContainer.innerHTML = '';
    q.options.forEach((opt, index) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.textContent = opt;
        btn.onclick = () => handleAnswer(index, btn);
        ui.optionsContainer.appendChild(btn);
    });
}

function handleAnswer(index, btn) {
    if (gameState.isProcessing) return;
    gameState.isProcessing = true;
    clearInterval(timerInterval);

    const correct = gameState.currentQuestion.correct;
    
    if (index === correct) {
        btn.classList.add('correct');
        dealDamage(gameState.currentQuestion.damage);
    } else {
        btn.classList.add('wrong');
        if(ui.optionsContainer.children[correct]) {
            ui.optionsContainer.children[correct].classList.add('correct');
        }
        setTimeout(() => nextTurn(true), 1500);
    }
}

function dealDamage(amount) {
    const target = gameState.turn === 'red' ? 'blue' : 'red';
    const targetEl = target === 'red' ? ui.redFighter : ui.blueFighter;
    
    targetEl.classList.add('damage-anim');
    setTimeout(() => targetEl.classList.remove('damage-anim'), 500);

    if (target === 'red') gameState.redHP -= amount;
    else gameState.blueHP -= amount;

    if (gameState.redHP < 0) gameState.redHP = 0;
    if (gameState.blueHP < 0) gameState.blueHP = 0;

    updateHPBars();
    saveSession(); // Save new HP

    if (gameState.redHP === 0 || gameState.blueHP === 0) {
        setTimeout(() => endGame("Knockout!"), 1000);
    } else {
        setTimeout(() => nextTurn(true), 1500);
    }
}

function updateHPBars() {
    ui.redHpBar.style.width = gameState.redHP + '%';
    ui.redHpBar.textContent = gameState.redHP;
    ui.blueHpBar.style.width = gameState.blueHP + '%';
    ui.blueHpBar.textContent = gameState.blueHP;
}

// --- TIMER ---
function resetTimer() {
    clearInterval(timerInterval);
    gameState.timeLeft = 20;
    ui.timerDisplay.textContent = gameState.timeLeft;
    
    timerInterval = setInterval(() => {
        gameState.timeLeft--;
        ui.timerDisplay.textContent = gameState.timeLeft;
        if (gameState.timeLeft <= 0) {
            clearInterval(timerInterval);
            handleTimeOut();
        }
    }, 1000);
}

function handleTimeOut() {
    if(gameState.isProcessing) return;
    ui.questionText.textContent = "TIME'S UP! Turn lost.";
    ui.optionsContainer.innerHTML = '';
    setTimeout(() => nextTurn(true), 2000);
}

// --- END GAME ---
function endGame(reason) {
    clearInterval(timerInterval);
    clearSession(); // Remove saved session
    
    ui.gameArena.classList.add('hidden');
    ui.gameOverScreen.classList.remove('hidden');
    ui.gameOverScreen.style.display = 'flex';
    
    ui.endReason.textContent = reason;

    if (gameState.redHP > gameState.blueHP) {
        ui.winnerText.textContent = `${gameState.redName} WINS!`;
        ui.winnerText.style.color = '#e74c3c';
    } else if (gameState.blueHP > gameState.redHP) {
        ui.winnerText.textContent = `${gameState.blueName} WINS!`;
        ui.winnerText.style.color = '#3498db';
    } else {
        ui.winnerText.textContent = "DRAW!";
        ui.winnerText.style.color = 'white';
    }
}

function forceEndMatch() {
    if(confirm("Stop current match?")) {
        endGame("Match Aborted");
        location.reload();
    }
}

// --- EDITOR LOGIC (Simplified) ---
function openEditor() {
    ui.editorScreen.classList.remove('hidden');
    renderEditorList();
    prepareNewQuestion();
}

function renderEditorList() {
    ui.editorList.innerHTML = '';
    questionsDB.forEach((q, index) => {
        const div = document.createElement('div');
        div.className = 'list-item';
        div.textContent = `[${q.topic}] ${q.q.substring(0, 20)}...`;
        div.onclick = () => loadQuestionIntoForm(index);
        ui.editorList.appendChild(div);
    });
}

function loadQuestionIntoForm(index) {
    editingIndex = index;
    const q = questionsDB[index];
    // Fill inputs
    ui.editInputs.q.value = q.q;
    ui.editInputs.o0.value = q.options[0];
    ui.editInputs.o1.value = q.options[1];
    ui.editInputs.o2.value = q.options[2];
    ui.editInputs.o3.value = q.options[3];
    ui.editInputs.correct.value = q.correct;
    ui.editInputs.level.value = q.level;
    ui.editInputs.dmg.value = q.damage;
    ui.editInputs.topic.value = q.topic;
    
    ui.deleteQBtn.style.display = 'inline-block';
}

function prepareNewQuestion() {
    editingIndex = -1;
    // Clear inputs
    Object.values(ui.editInputs).forEach(inp => inp.value = (inp.tagName === 'SELECT' ? inp.options[0].value : ''));
    ui.editInputs.dmg.value = 15; 
    ui.editInputs.topic.value = "Math";
    ui.deleteQBtn.style.display = 'none';
}

function saveQuestion() {
    const newQ = {
        q: ui.editInputs.q.value,
        options: [ui.editInputs.o0.value, ui.editInputs.o1.value, ui.editInputs.o2.value, ui.editInputs.o3.value],
        correct: parseInt(ui.editInputs.correct.value),
        level: ui.editInputs.level.value,
        damage: parseInt(ui.editInputs.dmg.value),
        topic: ui.editInputs.topic.value
    };

    if(editingIndex === -1) questionsDB.push(newQ);
    else questionsDB[editingIndex] = newQ;

    localStorage.setItem(DB_KEY, JSON.stringify(questionsDB));
    renderEditorList();
    prepareNewQuestion();
    alert("Saved!");
}

function deleteQuestion() {
    if(editingIndex > -1 && confirm("Delete?")) {
        questionsDB.splice(editingIndex, 1);
        localStorage.setItem(DB_KEY, JSON.stringify(questionsDB));
        renderEditorList();
        prepareNewQuestion();
    }
}

function resetDB() {
    if(confirm("Reset all questions to default?")) {
        localStorage.removeItem(DB_KEY);
        location.reload();
    }
}

// --- EVENT LISTENERS ---
ui.startBtn.addEventListener('click', startGame);
ui.restartBtn.addEventListener('click', () => { clearSession(); location.reload(); });
ui.editorOpenBtn.addEventListener('click', openEditor);
ui.editorCloseBtn.addEventListener('click', () => ui.editorScreen.classList.add('hidden'));
ui.addNewBtn.addEventListener('click', prepareNewQuestion);
ui.saveQBtn.addEventListener('click', saveQuestion);
ui.deleteQBtn.addEventListener('click', deleteQuestion);
ui.resetDbBtn.addEventListener('click', resetDB);
ui.forceEndBtn.addEventListener('click', forceEndMatch);

// Start
init();