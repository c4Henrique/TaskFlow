// Task Management System for ADHD
class TaskManager {
    constructor() {
        this.tasks = this.loadTasks();
        this.currentTaskIndex = 0;
        this.focusMode = false;
        this.timers = new Map();
        this.sounds = this.initializeSounds();
        this.filters = {
            status: 'all',
            priority: 'all',
            category: 'all'
        };
        this.fullscreenTaskId = null;
        this.init();
    }

    init() {
        this.bindEvents();
        this.renderTasks();
        this.loadTheme();
        this.updateEmptyState();
        this.updateStats();
        this.updateProgress();
    }

    // Initialize sound effects
    initializeSounds() {
        const context = new (window.AudioContext || window.webkitAudioContext)();
        return {
            success: () => this.playTone(context, 523.25, 0.2), // C5
            timer: () => this.playTone(context, 440, 0.5), // A4
        };
    }

    playTone(context, frequency, duration) {
        const oscillator = context.createOscillator();
        const gainNode = context.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(context.destination);
        
        oscillator.frequency.value = frequency;
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.3, context.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, context.currentTime + duration);
        
        oscillator.start(context.currentTime);
        oscillator.stop(context.currentTime + duration);
    }

    bindEvents() {
        // Add task
        document.getElementById('addTaskBtn').addEventListener('click', () => this.addTask());
        document.getElementById('taskInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.addTask();
        });

        // Theme toggle
        document.getElementById('themeToggle').addEventListener('click', () => this.toggleTheme());

        // Focus mode
        document.getElementById('focusModeBtn').addEventListener('click', () => this.toggleFocusMode());
        document.getElementById('exitFocusBtn').addEventListener('click', () => this.toggleFocusMode());
        document.getElementById('prevTaskBtn').addEventListener('click', () => this.navigateTask(-1));
        document.getElementById('nextTaskBtn').addEventListener('click', () => this.navigateTask(1));

        // Quick actions
        document.getElementById('clearCompletedBtn').addEventListener('click', () => this.clearCompleted());
        document.getElementById('sortTasksBtn').addEventListener('click', () => this.sortTasks());
        document.getElementById('exportTasksBtn').addEventListener('click', () => this.exportTasks());
        document.getElementById('importTasksBtn').addEventListener('click', () => this.importTasks());

        // Filters
        document.getElementById('statusFilter').addEventListener('change', (e) => this.updateFilter('status', e.target.value));
        document.getElementById('priorityFilter').addEventListener('change', (e) => this.updateFilter('priority', e.target.value));
        document.getElementById('categoryFilter').addEventListener('change', (e) => this.updateFilter('category', e.target.value));

        // File input for import
        document.getElementById('fileInput').addEventListener('change', (e) => this.handleFileImport(e));

        // Fullscreen timer events
        document.getElementById('closeFullscreenTimer').addEventListener('click', () => this.closeFullscreenTimer());
        document.getElementById('fullscreenStartBtn').addEventListener('click', () => this.startTimer(this.fullscreenTaskId));
        document.getElementById('fullscreenPauseBtn').addEventListener('click', () => this.pauseTimer(this.fullscreenTaskId));
        document.getElementById('fullscreenResetBtn').addEventListener('click', () => this.resetTimer(this.fullscreenTaskId));

        // Keyboard events for fullscreen timer
        document.addEventListener('keydown', (e) => {
            if (this.fullscreenTaskId && e.key === 'Escape') {
                this.closeFullscreenTimer();
            }
        });
    }

    addTask() {
        const input = document.getElementById('taskInput');
        const priority = document.getElementById('taskPriority').value;
        const category = document.getElementById('taskCategory').value;
        const text = input.value.trim();
        
        if (!text) return;

        const task = {
            id: Date.now(),
            text: text,
            completed: false,
            createdAt: new Date(),
            timeSpent: 0,
            priority: priority,
            category: category
        };

        this.tasks.unshift(task);
        this.saveTasks();
        this.renderTasks();
        input.value = '';
        this.updateEmptyState();
        this.updateStats();
        this.updateProgress();
        
        this.showNotification(`Tarefa "${text}" adicionada com sucesso!`, 'success');
        
        // Add animation
        setTimeout(() => {
            const taskElement = document.querySelector(`[data-task-id="${task.id}"]`);
            if (taskElement) taskElement.classList.add('new');
        }, 100);
    }

    deleteTask(id) {
        if (this.timers.has(id)) {
            clearInterval(this.timers.get(id).interval);
            this.timers.delete(id);
        }
        
        // Close fullscreen if this task is being displayed
        if (this.fullscreenTaskId === id) {
            this.closeFullscreenTimer();
        }
        
        const task = this.tasks.find(t => t.id === id);
        this.tasks = this.tasks.filter(task => task.id !== id);
        this.saveTasks();
        this.renderTasks();
        this.updateEmptyState();
        this.updateStats();
        this.updateProgress();
        
        if (task) {
            this.showNotification(`Tarefa "${task.text}" removida`, 'warning');
        }
    }

    completeTask(id) {
        const task = this.tasks.find(t => t.id === id);
        if (!task) return;

        task.completed = !task.completed;
        
        if (task.completed) {
            this.sounds.success();
            this.showNotification(`Parabéns! Tarefa concluída! 🎉`, 'success');
            const taskElement = document.querySelector(`[data-task-id="${id}"]`);
            if (taskElement) {
                taskElement.classList.add('completing');
                setTimeout(() => taskElement.classList.remove('completing'), 600);
            }
            
            // Close fullscreen if this task is completed
            if (this.fullscreenTaskId === id) {
                setTimeout(() => this.closeFullscreenTimer(), 1000);
            }
        } else {
            this.showNotification(`Tarefa desmarcada`, 'warning');
        }

        this.saveTasks();
        this.renderTasks();
        this.updateStats();
        this.updateProgress();
        this.updateFullscreenTimer();
    }

    editTask(id, newText) {
        const task = this.tasks.find(t => t.id === id);
        if (task && newText.trim()) {
            task.text = newText.trim();
            this.saveTasks();
            this.renderTasks();
            this.updateFullscreenTimer();
            this.showNotification('Tarefa editada', 'success');
        }
    }

    openFullscreenTimer(taskId) {
        const task = this.tasks.find(t => t.id === taskId);
        if (!task) return;

        this.fullscreenTaskId = taskId;
        
        // Update fullscreen timer content
        document.getElementById('fullscreenTaskTitle').textContent = task.text;
        document.getElementById('fullscreenTaskCategory').textContent = task.category.charAt(0).toUpperCase() + task.category.slice(1);
        document.getElementById('fullscreenTaskPriority').textContent = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
        
        // Show fullscreen overlay
        document.getElementById('fullscreenTimer').style.display = 'flex';
        document.body.style.overflow = 'hidden'; // Prevent background scrolling
        
        // Update timer display
        this.updateFullscreenTimerDisplay();
        
        this.showNotification('Cronômetro em tela cheia ativado! 🕐', 'success');
    }

    closeFullscreenTimer() {
        this.fullscreenTaskId = null;
        document.getElementById('fullscreenTimer').style.display = 'none';
        document.body.style.overflow = 'auto'; // Restore scrolling
        this.showNotification('Cronômetro em tela cheia fechado', 'warning');
    }

    updateFullscreenTimer() {
        if (!this.fullscreenTaskId) return;
        
        const task = this.tasks.find(t => t.id === this.fullscreenTaskId);
        if (!task) {
            this.closeFullscreenTimer();
            return;
        }
        
        // Update task info in fullscreen
        document.getElementById('fullscreenTaskTitle').textContent = task.text;
        document.getElementById('fullscreenTaskCategory').textContent = task.category.charAt(0).toUpperCase() + task.category.slice(1);
        document.getElementById('fullscreenTaskPriority').textContent = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
    }

    updateFullscreenTimerDisplay() {
        if (!this.fullscreenTaskId) return;
        
        const timer = this.timers.get(this.fullscreenTaskId);
        const display = document.getElementById('fullscreenTimerDisplay');
        
        let totalSeconds = 0;
        if (timer) {
            totalSeconds = Math.floor((timer.elapsed + (timer.running ? Date.now() - timer.startTime : 0)) / 1000);
        }

        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        display.textContent = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    clearCompleted() {
        const completedCount = this.tasks.filter(t => t.completed).length;
        if (completedCount === 0) {
            this.showNotification('Nenhuma tarefa concluída para limpar', 'warning');
            return;
        }

        this.tasks = this.tasks.filter(t => !t.completed);
        this.saveTasks();
        this.renderTasks();
        this.updateEmptyState();
        this.updateStats();
        this.updateProgress();
        
        this.showNotification(`${completedCount} tarefa(s) concluída(s) removida(s)`, 'success');
    }

    sortTasks() {
        const priorityOrder = { high: 3, medium: 2, low: 1 };
        this.tasks.sort((a, b) => {
            if (a.completed !== b.completed) {
                return a.completed - b.completed; // Incomplete tasks first
            }
            return priorityOrder[b.priority] - priorityOrder[a.priority]; // High priority first
        });
        
        this.saveTasks();
        this.renderTasks();
        this.showNotification('Tarefas ordenadas por prioridade', 'success');
    }

    exportTasks() {
        const dataStr = JSON.stringify(this.tasks, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = `tarefas-${new Date().toISOString().split('T')[0]}.json`;
        link.click();
        
        URL.revokeObjectURL(url);
        this.showNotification('Tarefas exportadas com sucesso!', 'success');
    }

    importTasks() {
        document.getElementById('fileInput').click();
    }

    handleFileImport(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const importedTasks = JSON.parse(e.target.result);
                if (Array.isArray(importedTasks)) {
                    this.tasks = [...this.tasks, ...importedTasks];
                    this.saveTasks();
                    this.renderTasks();
                    this.updateEmptyState();
                    this.updateStats();
                    this.updateProgress();
                    this.showNotification(`${importedTasks.length} tarefa(s) importada(s)!`, 'success');
                } else {
                    throw new Error('Formato inválido');
                }
            } catch (error) {
                this.showNotification('Erro ao importar arquivo. Verifique o formato.', 'error');
            }
        };
        reader.readAsText(file);
        event.target.value = ''; // Reset file input
    }

    updateFilter(type, value) {
        this.filters[type] = value;
        this.renderTasks();
    }

    getFilteredTasks() {
        return this.tasks.filter(task => {
            if (this.filters.status === 'pending' && task.completed) return false;
            if (this.filters.status === 'completed' && !task.completed) return false;
            if (this.filters.priority !== 'all' && task.priority !== this.filters.priority) return false;
            if (this.filters.category !== 'all' && task.category !== this.filters.category) return false;
            return true;
        });
    }

    startTimer(id) {
        if (this.timers.has(id)) return;

        const timer = {
            startTime: Date.now(),
            elapsed: 0,
            interval: setInterval(() => this.updateTimer(id), 1000),
            running: true
        };

        this.timers.set(id, timer);
        this.updateTimerDisplay(id);
        
        if (this.fullscreenTaskId === id) {
            this.updateFullscreenTimerDisplay();
        }
    }

    pauseTimer(id) {
        const timer = this.timers.get(id);
        if (!timer) return;

        if (timer.running) {
            clearInterval(timer.interval);
            timer.elapsed += Date.now() - timer.startTime;
            timer.running = false;
        } else {
            timer.startTime = Date.now();
            timer.interval = setInterval(() => this.updateTimer(id), 1000);
            timer.running = true;
        }
        
        this.updateTimerDisplay(id);
        
        if (this.fullscreenTaskId === id) {
            this.updateFullscreenTimerDisplay();
        }
    }

    resetTimer(id) {
        const timer = this.timers.get(id);
        if (timer) {
            clearInterval(timer.interval);
            this.timers.delete(id);
        }
        this.updateTimerDisplay(id);
        
        if (this.fullscreenTaskId === id) {
            this.updateFullscreenTimerDisplay();
        }
    }

    updateTimer(id) {
        const timer = this.timers.get(id);
        if (!timer) return;

        this.updateTimerDisplay(id);
        
        if (this.fullscreenTaskId === id) {
            this.updateFullscreenTimerDisplay();
        }
    }

    updateTimerDisplay(id) {
        const timer = this.timers.get(id);
        const display = document.querySelector(`[data-task-id="${id}"] .timer-display`);
        
        if (!display) return;

        let totalSeconds = 0;
        if (timer) {
            totalSeconds = Math.floor((timer.elapsed + (timer.running ? Date.now() - timer.startTime : 0)) / 1000);
        }

        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        display.textContent = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        
        // Update task time spent
        const task = this.tasks.find(t => t.id === id);
        if (task) {
            task.timeSpent = totalSeconds;
            this.saveTasks();
        }
    }

    toggleFocusMode() {
        this.focusMode = !this.focusMode;
        
        const focusControls = document.getElementById('focusControls');
        const focusModeBtn = document.getElementById('focusModeBtn');
        const tasksContainer = document.getElementById('tasksContainer');
        const filterControls = document.getElementById('filterControls');
        
        if (this.focusMode) {
            focusControls.style.display = 'flex';
            focusModeBtn.style.display = 'none';
            filterControls.style.display = 'none';
            tasksContainer.classList.add('focus-mode');
            this.currentTaskIndex = 0;
            this.showNotification('Modo Foco ativado! 🎯', 'success');
        } else {
            focusControls.style.display = 'none';
            focusModeBtn.style.display = 'flex';
            filterControls.style.display = 'block';
            tasksContainer.classList.remove('focus-mode');
            this.showNotification('Modo Foco desativado', 'warning');
        }
        
        this.renderTasks();
        this.updateFocusNavigation();
    }

    navigateTask(direction) {
        const activeTasks = this.tasks.filter(t => !t.completed);
        if (activeTasks.length === 0) return;

        this.currentTaskIndex += direction;
        if (this.currentTaskIndex < 0) this.currentTaskIndex = activeTasks.length - 1;
        if (this.currentTaskIndex >= activeTasks.length) this.currentTaskIndex = 0;

        this.renderTasks();
        this.updateFocusNavigation();
    }

    updateFocusNavigation() {
        const activeTasks = this.tasks.filter(t => !t.completed);
        const counter = document.getElementById('taskCounter');
        
        if (activeTasks.length > 0) {
            counter.textContent = `${this.currentTaskIndex + 1} de ${activeTasks.length}`;
        } else {
            counter.textContent = '0 de 0';
        }
    }

    renderTasks() {
        const tasksList = document.getElementById('tasksList');
        tasksList.innerHTML = '';

        let tasksToShow = this.getFilteredTasks();
        
        if (this.focusMode) {
            const activeTasks = this.tasks.filter(t => !t.completed);
            if (activeTasks.length > 0 && activeTasks[this.currentTaskIndex]) {
                tasksToShow = [activeTasks[this.currentTaskIndex]];
            } else {
                tasksToShow = [];
            }
        }

        tasksToShow.forEach(task => {
            const li = document.createElement('li');
            li.className = `task-item ${task.completed ? 'completed' : ''} ${this.focusMode ? 'focus-mode' : ''}`;
            li.setAttribute('data-task-id', task.id);
            
            const priorityEmoji = { high: '🔴', medium: '🟡', low: '🟢' };
            const categoryEmoji = { 
                geral: '📋', 
                trabalho: '💼', 
                pessoal: '🏠', 
                estudo: '📚', 
                saude: '❤️' 
            };
            
            li.innerHTML = `
                <div class="task-header">
                    <div class="task-content">
                        <div class="task-text ${task.completed ? 'completed' : ''}" 
                             contenteditable="${!task.completed}" 
                             onblur="taskManager.editTask(${task.id}, this.textContent)">${task.text}</div>
                        <div class="task-meta">
                            Criado em ${new Date(task.createdAt).toLocaleDateString('pt-BR')}
                            <span class="task-priority ${task.priority}">${priorityEmoji[task.priority]} ${task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}</span>
                            <span class="task-category">${categoryEmoji[task.category]} ${task.category.charAt(0).toUpperCase() + task.category.slice(1)}</span>
                        </div>
                    </div>
                    <div class="task-actions">
                        <button class="btn-small btn-complete" onclick="taskManager.completeTask(${task.id})" 
                                title="${task.completed ? 'Desmarcar' : 'Completar'}">
                            ${task.completed ? '↩️' : '✅'}
                        </button>
                        <button class="btn-small btn-delete" onclick="taskManager.deleteTask(${task.id})" title="Excluir">
                            🗑️
                        </button>
                    </div>
                </div>
                <div class="timer-section">
                    <div class="timer-display" onclick="taskManager.openFullscreenTimer(${task.id})" title="Clique para tela cheia">00:00:00</div>
                    <div class="timer-controls">
                        <button class="timer-btn start" onclick="taskManager.startTimer(${task.id})" title="Iniciar">▶️</button>
                        <button class="timer-btn pause" onclick="taskManager.pauseTimer(${task.id})" title="Pausar/Continuar">⏸️</button>
                        <button class="timer-btn reset" onclick="taskManager.resetTimer(${task.id})" title="Reiniciar">🔄</button>
                    </div>
                </div>
            `;
            
            tasksList.appendChild(li);
            this.updateTimerDisplay(task.id);
        });
    }

    updateEmptyState() {
        const emptyState = document.getElementById('emptyState');
        const tasksList = document.getElementById('tasksList');
        
        if (this.tasks.length === 0) {
            emptyState.style.display = 'block';
            tasksList.style.display = 'none';
        } else {
            emptyState.style.display = 'none';
            tasksList.style.display = 'flex';
        }
    }

    updateStats() {
        const stats = this.getStats();
        
        document.getElementById('totalTasks').textContent = stats.total;
        document.getElementById('completedTasks').textContent = stats.completed;
        document.getElementById('pendingTasks').textContent = stats.pending;
        document.getElementById('completionRate').textContent = `${stats.completionRate}%`;
        document.getElementById('totalTime').textContent = this.formatTime(stats.totalTimeSpent);
    }

    updateProgress() {
        const stats = this.getStats();
        const progressSection = document.getElementById('progressSection');
        const progressFill = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');
        
        if (stats.total > 0) {
            progressSection.style.display = 'block';
            progressFill.style.width = `${stats.completionRate}%`;
            progressText.textContent = `${stats.completed} de ${stats.total} tarefas concluídas`;
        } else {
            progressSection.style.display = 'none';
        }
    }

    formatTime(seconds) {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        
        if (hours > 0) {
            return `${hours}h ${minutes}m`;
        } else if (minutes > 0) {
            return `${minutes}m`;
        } else {
            return `${seconds}s`;
        }
    }

    showNotification(message, type = 'success') {
        const container = document.getElementById('notifications');
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        container.appendChild(notification);
        
        // Auto remove after 3 seconds
        setTimeout(() => {
            notification.style.opacity = '0';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 3000);
    }

    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        
        const themeToggle = document.getElementById('themeToggle');
        themeToggle.textContent = newTheme === 'dark' ? '☀️' : '🌙';
        
        this.showNotification(`Tema ${newTheme === 'dark' ? 'escuro' : 'claro'} ativado`, 'success');
    }

    loadTheme() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
        
        const themeToggle = document.getElementById('themeToggle');
        themeToggle.textContent = savedTheme === 'dark' ? '☀️' : '🌙';
    }

    saveTasks() {
        localStorage.setItem('adhd-tasks', JSON.stringify(this.tasks));
    }

    loadTasks() {
        const saved = localStorage.getItem('adhd-tasks');
        return saved ? JSON.parse(saved) : [];
    }

    // Statistics and insights
    getStats() {
        const total = this.tasks.length;
        const completed = this.tasks.filter(t => t.completed).length;
        const totalTime = this.tasks.reduce((sum, task) => sum + (task.timeSpent || 0), 0);
        
        return {
            total,
            completed,
            pending: total - completed,
            completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
            totalTimeSpent: totalTime
        };
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.taskManager = new TaskManager();
    
    // Add keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey) {
            switch(e.key) {
                case 'n':
                    e.preventDefault();
                    document.getElementById('taskInput').focus();
                    break;
                case 'f':
                    e.preventDefault();
                    window.taskManager.toggleFocusMode();
                    break;
                case 'd':
                    e.preventDefault();
                    window.taskManager.toggleTheme();
                    break;
            }
        }
    });
    
    // Update stats every 30 seconds
    setInterval(() => {
        window.taskManager.updateStats();
        window.taskManager.updateProgress();
    }, 30000);
});
