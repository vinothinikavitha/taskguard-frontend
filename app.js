// Config
const API_BASE = "https://backend-gx2q.onrender.com";

// App State
let state = {
    token: localStorage.getItem("token") || null,
    user: JSON.parse(localStorage.getItem("user")) || null,
    currentView: "dashboard",
    initiatives: [],
    tasks: [],
    activeMilestones: [],
    selectedInitiativeIdForMilestones: null
};

// Toast Notification
function showToast(message, type = "info") {
    const toast = document.getElementById("toast");
    const icon = document.getElementById("toast-icon");
    const text = document.getElementById("toast-message");
    
    toast.className = `toast ${type}`;
    text.textContent = message;
    
    const icons = { success: "bx bx-check-circle", error: "bx bx-x-circle" };
    icon.className = icons[type] || "bx bx-info-circle";
    
    toast.classList.remove("hidden");
    setTimeout(() => toast.classList.add("hidden"), 4000);
}

// Fetch Helper with Auth Headers
async function apiCall(endpoint, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...options.headers,
        ...(state.token && { "Authorization": `Bearer ${state.token}` })
    };
    
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
        if (response.status === 204) return null;
        
        const contentType = response.headers.get("content-type");
        const data = contentType && contentType.includes("application/json") 
            ? await response.json() 
            : await response.text();
            
        if (!response.ok) {
            if (response.status === 403) {
                handleLogout();
                throw new Error("Session expired or unauthorized. Please log in.");
            }
            throw new Error(data.message || data || "API Error encountered.");
        }
        return data;
    } catch (err) {
        console.error("API Call failure:", err);
        showToast(err.message, "error");
        throw err;
    }
}

// Auth Switch Tabs
function switchAuthTab(tab) {
    const isLogin = tab === "login";
    document.getElementById("login-form").classList.toggle("active-form", isLogin);
    document.getElementById("register-form").classList.toggle("active-form", !isLogin);
    document.getElementById("tab-login").classList.toggle("active", isLogin);
    document.getElementById("tab-register").classList.toggle("active", !isLogin);
}

// Login
async function handleLogin(event) {
    event.preventDefault();
    const email = document.getElementById("login-email").value;
    const password = document.getElementById("login-password").value;
    
    try {
        const authData = await apiCall("/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password })
        });
        
        if (!authData || !authData.token) {
            showToast("Invalid credentials, try again.", "error");
            return;
        }
        
        const user = {
            id: authData.id,
            email: authData.email,
            username: authData.fullName,
            role: authData.domainRole
        };
        
        state.token = authData.token;
        state.user = user;
        localStorage.setItem("token", authData.token);
        localStorage.setItem("user", JSON.stringify(user));
        
        showToast("Logged in successfully!", "success");
        initApp();
    } catch (err) {}
}

// Register
async function handleRegister(event) {
    event.preventDefault();
    const username = document.getElementById("reg-username").value;
    const email = document.getElementById("reg-email").value;
    const password = document.getElementById("reg-password").value;
    const role = document.getElementById("reg-role").value;
    
    try {
        await apiCall("/auth/register", {
            method: "POST",
            body: JSON.stringify({ username, email, password, role })
        });
        showToast("Registration successful! Please log in.", "success");
        switchAuthTab("login");
    } catch (err) {}
}

// Logout
function handleLogout() {
    state.token = null;
    state.user = null;
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    document.getElementById("auth-screen").classList.remove("hidden");
    document.getElementById("main-screen").classList.add("hidden");
}

// Initialise App Screen View
function initApp() {
    if (state.token && state.user) {
        document.getElementById("auth-screen").classList.add("hidden");
        document.getElementById("main-screen").classList.remove("hidden");
        document.getElementById("user-display-name").textContent = state.user.username;
        document.getElementById("user-display-role").textContent = state.user.role.replace("_", " ");
        navigate(state.currentView);
    } else {
        handleLogout();
    }
}

// Navigation & Tab Router
function navigate(view) {
    state.currentView = view;
    
    document.querySelectorAll(".menu-item").forEach(item => item.classList.toggle("active", item.id === `menu-${view}`));
    document.querySelectorAll(".view-section").forEach(sec => sec.classList.toggle("hidden", sec.id !== `view-${view}`));
    
    const actionContainer = document.getElementById("header-action-container");
    actionContainer.innerHTML = "";
    
    const isManager = state.user.role === "PROJECT_MANAGER" || state.user.role === "PROJECT_DIRECTOR";
    const isDirector = state.user.role === "PROJECT_DIRECTOR";
    
    const views = {
        dashboard: { t: "Dashboard", s: "High-level overview of metrics and status", f: loadDashboard },
        initiatives: {
            t: "Project Initiatives",
            s: "Manage high-level project codes, scopes, and budgets",
            f: loadInitiatives,
            btn: isManager ? `<button class="btn btn-primary" onclick="openInitiativeModal()"><i class="bx bx-plus"></i><span>New Initiative</span></button>` : ''
        },
        tasks: {
            t: "Task Kanban",
            s: "Sprint planning and agile progress tracker",
            f: loadTasks,
            btn: `<button class="btn btn-primary" onclick="openTaskModal()"><i class="bx bx-plus"></i><span>Create Task</span></button>`
        },
        accounts: {
            t: "System Accounts",
            s: "Provision and manage system users and access roles",
            f: loadAccounts,
            btn: isDirector ? `<button class="btn btn-primary" onclick="openAccountModal()"><i class="bx bx-user-plus"></i><span>Provision Account</span></button>` : ''
        },
        submissions: { t: "Submissions", s: "Review deliverables and time tracking submissions", f: loadSubmissions }
    };
    
    const cfg = views[view];
    if (cfg) {
        document.getElementById("current-view-title").textContent = cfg.t;
        document.getElementById("current-view-subtitle").textContent = cfg.s;
        if (cfg.btn) actionContainer.innerHTML = cfg.btn;
        cfg.f();
    }
}

// Format currency
function formatCurrency(amount) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount || 0);
}

// Renders the dashboard metrics and summaries
async function loadDashboard() {
    try {
        const initiatives = await apiCall("/api/v1/initiatives") || [];
        const isContributor = state.user && state.user.role === "TEAM_CONTRIBUTOR";
        const tasks = await apiCall(isContributor ? "/api/v1/tasks/my-tasks" : "/api/v1/tasks") || [];
        
        state.initiatives = initiatives;
        state.tasks = tasks;
        
        document.getElementById("metric-total-initiatives").textContent = initiatives.length;
        document.getElementById("metric-total-tasks").textContent = tasks.length;
        
        const totalBudget = initiatives.reduce((sum, init) => sum + (init.budgetAllocated || 0), 0);
        const consumedBudget = initiatives.reduce((sum, init) => sum + (init.budgetConsumed || 0), 0);
        
        document.getElementById("metric-allocated-budget").textContent = formatCurrency(totalBudget);
        document.getElementById("metric-consumed-budget").textContent = formatCurrency(consumedBudget);
        
        const tableBody = document.getElementById("dashboard-initiatives-table");
        if (initiatives.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" class="text-center">No initiatives found.</td></tr>`;
        } else {
            tableBody.innerHTML = initiatives.slice(0, 5).map(init => `
                <tr>
                    <td><strong>${init.projectCode}</strong></td>
                    <td>${init.title}</td>
                    <td><span class="status-tag ${init.status.toLowerCase()}">${init.status}</span></td>
                    <td>${init.startDate || "N/A"}</td>
                    <td>${init.targetEndDate ? init.targetEndDate.split("T")[0] : "N/A"}</td>
                </tr>
            `).join("");
        }
        
        const recentTasksList = document.getElementById("dashboard-tasks-list");
        if (tasks.length === 0) {
            recentTasksList.innerHTML = `<div class="empty-state">${isContributor ? "No tasks assigned" : "No recent tasks."}</div>`;
        } else {
            recentTasksList.innerHTML = tasks.slice(0, 5).map(task => `
                <div class="recent-task-item ${task.priority.toLowerCase()}">
                    <div class="recent-task-info">
                        <h4>${task.title}</h4>
                        <span>${task.taskCode} • Status: ${task.status}</span>
                    </div>
                    <span class="status-tag ${task.priority.toLowerCase()}">${task.priority}</span>
                </div>
            `).join("");
        }
    } catch (err) {}
}

// Load initiatives grid
async function loadInitiatives() {
    try {
        const initiatives = await apiCall("/api/v1/initiatives") || [];
        state.initiatives = initiatives;
        
        const grid = document.getElementById("initiatives-grid");
        if (initiatives.length === 0) {
            grid.innerHTML = `<div class="card grid-span-2 text-center text-secondary">No initiatives registered yet.</div>`;
            return;
        }
        
        grid.innerHTML = initiatives.map(init => {
            const consumed = init.budgetConsumed || 0;
            const pct = Math.min(100, Math.round((consumed / (init.budgetAllocated || 1)) * 100));
            const isManager = state.user.role === "PROJECT_MANAGER" || state.user.role === "PROJECT_DIRECTOR";
            
            return `
                <div class="card initiative-card">
                    <div class="initiative-card-header">
                        <div>
                            <span class="code">${init.projectCode}</span>
                            <h3>${init.title}</h3>
                        </div>
                        <span class="status-tag ${init.status.toLowerCase()}">${init.status}</span>
                    </div>
                    <p class="initiative-description">${init.description || "No description provided."}</p>
                    
                    <div class="budget-progress-container">
                        <div class="budget-labels">
                            <span>Consumed: ${formatCurrency(consumed)}</span>
                            <span>${pct}% of ${formatCurrency(init.budgetAllocated)}</span>
                        </div>
                        <div class="budget-bar-bg">
                            <div class="budget-bar-fill" style="width: ${pct}%"></div>
                        </div>
                    </div>
                    
                    <div class="initiative-footer">
                        <div class="initiative-dates">
                            <span>Start: ${init.startDate || "N/A"}</span>
                            <span>End: ${init.targetEndDate ? init.targetEndDate.replace("T", " ") : "N/A"}</span>
                        </div>
                        <div class="initiative-actions">
                            <button class="btn btn-secondary btn-text" onclick="openMilestonesModal(${init.id}, '${init.title}')" title="Manage Milestones">
                                <i class="bx bx-flag"></i>
                            </button>
                            ${isManager ? `
                                <button class="btn btn-secondary btn-text" onclick="openInitiativeModal(${init.id})" title="Edit">
                                    <i class="bx bx-edit-alt"></i>
                                </button>
                                <button class="btn btn-secondary btn-text text-red" onclick="deleteInitiative(${init.id})" title="Delete">
                                    <i class="bx bx-trash"></i>
                                </button>
                            ` : ""}
                        </div>
                    </div>
                </div>
            `;
        }).join("");
    } catch (err) {}
}

// Load Kanban Tasks
async function loadTasks() {
    try {
        const isContributor = state.user && state.user.role === "TEAM_CONTRIBUTOR";
        const tasks = await apiCall(isContributor ? "/api/v1/tasks/my-tasks" : "/api/v1/tasks") || [];
        state.tasks = tasks;
        
        const filterSelect = document.getElementById("kanban-initiative-select");
        const selectedInitId = filterSelect.value;
        
        if (state.initiatives.length === 0) {
            state.initiatives = await apiCall("/api/v1/initiatives") || [];
        }
        
        filterSelect.innerHTML = `<option value="">All Initiatives</option>` + state.initiatives.map(init => `
            <option value="${init.id}" ${selectedInitId == init.id ? "selected" : ""}>${init.projectCode} - ${init.title}</option>
        `).join("");
        
        const filteredTasks = selectedInitId 
            ? tasks.filter(t => !t.initiativeId || t.initiativeId == selectedInitId)
            : tasks;
            
        const cols = {
            "PENDING": document.getElementById("cards-pending"),
            "IN_PROGRESS": document.getElementById("cards-in-progress"),
            "COMPLETED": document.getElementById("cards-completed")
        };
        const counts = {
            "PENDING": document.getElementById("count-pending"),
            "IN_PROGRESS": document.getElementById("count-in-progress"),
            "COMPLETED": document.getElementById("count-completed")
        };
        
        Object.keys(cols).forEach(k => {
            cols[k].innerHTML = "";
            counts[k].textContent = "0";
        });
        
        const grouped = { PENDING: [], IN_PROGRESS: [], COMPLETED: [] };
        filteredTasks.forEach(task => {
            const statusKey = task.status || "PENDING";
            if (grouped[statusKey]) grouped[statusKey].push(task);
        });
        
        Object.keys(grouped).forEach(statusKey => {
            counts[statusKey].textContent = grouped[statusKey].length;
            const col = cols[statusKey];
            
            if (grouped[statusKey].length === 0) {
                col.innerHTML = `<div class="empty-state">Drop tasks here</div>`;
            } else {
                col.innerHTML = grouped[statusKey].map(task => `
                    <div class="kanban-card" draggable="true" ondragstart="handleDragStart(event, ${task.id})" id="task-card-${task.id}">
                        <div class="kanban-card-top">
                            <span class="priority-indicator ${task.priority.toLowerCase()}">${task.priority}</span>
                            <span class="code">${task.taskCode}</span>
                        </div>
                        <h4>${task.title}</h4>
                        <p>${task.description || "No description."}</p>
                        <div class="kanban-card-details">
                            <div class="hours">
                                <i class="bx bx-time"></i>
                                <span>${task.loggedHours || 0}/${task.estimatedHours} hrs</span>
                            </div>
                            <div class="actions">
                                ${state.user.role === 'TEAM_CONTRIBUTOR' && task.status !== 'COMPLETED' ? `
                                    <button class="btn btn-secondary btn-text" onclick="openSubmissionModal(${task.id}, '${task.taskCode} - ${task.title}')" title="Submit Work" style="margin-right: 6px;">
                                        <i class="bx bx-send" style="font-size: 1.1rem"></i>
                                    </button>
                                ` : ''}
                                <button class="btn-close" style="font-size: 1.1rem" onclick="openTaskModal(${task.id})" title="Edit Task">
                                    <i class="bx bx-edit-alt"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                `).join("");
            }
        });
    } catch (err) {}
}

// Modal handling
function openModal(modalId) {
    document.getElementById("modal-backdrop").classList.remove("hidden");
    document.getElementById(modalId).classList.remove("hidden");
}

function closeActiveModal() {
    document.getElementById("modal-backdrop").classList.add("hidden");
    document.querySelectorAll(".modal").forEach(el => el.classList.add("hidden"));
}

// Open Initiative Modal (Create or Edit)
function openInitiativeModal(id = null) {
    const form = document.getElementById("initiative-form");
    form.reset();
    
    const titleEl = document.getElementById("initiative-modal-title");
    const idEl = document.getElementById("initiative-id");
    const codeEl = document.getElementById("init-code");
    
    if (id) {
        titleEl.textContent = "Edit Initiative";
        idEl.value = id;
        codeEl.disabled = true;
        
        const init = state.initiatives.find(i => i.id === id);
        if (init) {
            document.getElementById("init-code").value = init.projectCode;
            document.getElementById("init-title").value = init.title;
            document.getElementById("init-desc").value = init.description || "";
            document.getElementById("init-budget-alloc").value = init.budgetAllocated;
            document.getElementById("init-budget-cons").value = init.budgetConsumed || 0;
            document.getElementById("init-start-date").value = init.startDate;
            document.getElementById("init-end-date").value = init.targetEndDate;
            document.getElementById("init-status").value = init.status;
        }
    } else {
        titleEl.textContent = "New Initiative";
        idEl.value = "";
        codeEl.disabled = false;
    }
    openModal("modal-initiative");
}

// Submit Initiative Form
async function submitInitiativeForm(event) {
    event.preventDefault();
    const id = document.getElementById("initiative-id").value;
    const payload = {
        projectCode: document.getElementById("init-code").value,
        title: document.getElementById("init-title").value,
        description: document.getElementById("init-desc").value,
        budgetAllocated: parseFloat(document.getElementById("init-budget-alloc").value),
        budgetConsumed: parseFloat(document.getElementById("init-budget-cons").value || 0),
        startDate: document.getElementById("init-start-date").value,
        targetEndDate: document.getElementById("init-end-date").value,
        status: document.getElementById("init-status").value
    };
    
    try {
        await apiCall(id ? `/api/v1/initiatives/${id}` : "/api/v1/initiatives/create", {
            method: id ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });
        showToast(`Initiative ${id ? "updated" : "created"} successfully!`, "success");
        closeActiveModal();
        loadInitiatives();
    } catch (err) {}
}

// Delete Initiative
async function deleteInitiative(id) {
    if (!confirm("Are you sure you want to delete this initiative and all its child components?")) return;
    try {
        await apiCall(`/api/v1/initiatives/${id}`, { method: "DELETE" });
        showToast("Initiative deleted successfully.", "success");
        loadInitiatives();
    } catch (err) {}
}

// Open Milestones Management Modal
async function openMilestonesModal(initiativeId, initiativeTitle) {
    state.selectedInitiativeIdForMilestones = initiativeId;
    document.getElementById("milestone-initiative-id").value = initiativeId;
    document.getElementById("milestone-modal-title").textContent = `Milestones - ${initiativeTitle}`;
    document.getElementById("milestone-form").reset();
    await loadMilestonesForSelectedInitiative();
    openModal("modal-milestones");
}

// Load Milestones for active initiative
async function loadMilestonesForSelectedInitiative() {
    const container = document.getElementById("milestones-list-container");
    container.innerHTML = `<div class="text-center py-4"><i class="bx bx-loader-alt bx-spin" style="font-size: 1.5rem"></i></div>`;
    
    try {
        const milestones = await apiCall(`/api/v1/milestones/initiative/${state.selectedInitiativeIdForMilestones}`) || [];
        state.activeMilestones = milestones;
        
        if (milestones.length === 0) {
            container.innerHTML = `<div class="empty-state">No milestones registered yet.</div>`;
            return;
        }
        
        container.innerHTML = milestones.map(m => `
            <div class="milestone-item">
                <div class="milestone-item-info">
                    <h4>${m.title}</h4>
                    <p>Allocated Hours: ${m.allocatedhrs} hrs • Target: ${m.targetDate}</p>
                </div>
                <div class="milestone-item-right">
                    <span class="status-tag ${m.status.toLowerCase()}">${m.status}</span>
                    <button class="btn btn-close" style="font-size: 1.1rem" onclick="deleteMilestone(${m.id})" title="Delete Milestone">
                        <i class="bx bx-trash text-red"></i>
                    </button>
                </div>
            </div>
        `).join("");
    } catch (err) {
        container.innerHTML = `<div class="empty-state text-red">Failed to load milestones.</div>`;
    }
}

// Create Milestone
async function submitMilestoneForm(event) {
    event.preventDefault();
    const initiativeId = document.getElementById("milestone-initiative-id").value;
    const payload = {
        initiativeId: parseInt(initiativeId),
        title: document.getElementById("mile-title").value,
        targetDate: document.getElementById("mile-target-date").value,
        allocatedhrs: parseInt(document.getElementById("mile-hours").value),
        status: document.getElementById("mile-status").value
    };
    
    try {
        await apiCall("/api/v1/milestones", {
            method: "POST",
            body: JSON.stringify(payload)
        });
        showToast("Milestone created successfully!", "success");
        document.getElementById("milestone-form").reset();
        loadMilestonesForSelectedInitiative();
    } catch (err) {}
}

// Delete Milestone
async function deleteMilestone(id) {
    if (!confirm("Delete this milestone?")) return;
    try {
        await apiCall(`/api/v1/milestones/${id}`, { method: "DELETE" });
        showToast("Milestone deleted successfully.", "success");
        loadMilestonesForSelectedInitiative();
    } catch (err) {}
}

// Open Task Create / Edit Modal
async function openTaskModal(taskId = null) {
    const form = document.getElementById("task-form");
    form.reset();
    
    const titleEl = document.getElementById("task-modal-title");
    const idEl = document.getElementById("task-id");
    const initSelect = document.getElementById("task-init-select");
    const codeInput = document.getElementById("task-code-input");
    
    if (state.initiatives.length === 0) {
        state.initiatives = await apiCall("/api/v1/initiatives") || [];
    }
    
    initSelect.innerHTML = `<option value="">Select Initiative</option>` + state.initiatives.map(init => `
        <option value="${init.id}">${init.projectCode} - ${init.title}</option>
    `).join("");
    
    if (taskId) {
        titleEl.textContent = "Edit Task";
        idEl.value = taskId;
        codeInput.disabled = true;
        
        const task = state.tasks.find(t => t.id === taskId);
        if (task) {
            document.getElementById("task-code-input").value = task.taskCode;
            document.getElementById("task-title-input").value = task.title;
            document.getElementById("task-desc-input").value = task.description || "";
            document.getElementById("task-priority-input").value = task.priority;
            document.getElementById("task-due-date").value = task.dueDate;
            document.getElementById("task-est-hours").value = task.estimatedHours;
            document.getElementById("task-logged-hours").value = task.loggedHours || 0;
            document.getElementById("task-status-input").value = task.status;
            
            if (task.initiativeId) {
                initSelect.value = task.initiativeId;
                await loadMilestonesForTaskModal(task.initiativeId, task.milestoneId);
            }
        }
    } else {
        titleEl.textContent = "New Task";
        idEl.value = "";
        codeInput.disabled = false;
        document.getElementById("task-mile-select").innerHTML = `<option value="">None</option>`;
    }
    openModal("modal-task");
}

// Load Milestones dynamically for Task Form Select
async function loadMilestonesForTaskModal(initiativeId, selectedMilestoneId = null) {
    const mileSelect = document.getElementById("task-mile-select");
    mileSelect.innerHTML = `<option value="">Loading milestones...</option>`;
    
    if (!initiativeId) {
        mileSelect.innerHTML = `<option value="">None</option>`;
        return;
    }
    
    try {
        const milestones = await apiCall(`/api/v1/milestones/initiative/${initiativeId}`) || [];
        if (milestones.length === 0) {
            mileSelect.innerHTML = `<option value="">No milestones found</option>`;
            return;
        }
        
        mileSelect.innerHTML = `<option value="">None</option>` + milestones.map(m => `
            <option value="${m.id}" ${selectedMilestoneId == m.id ? "selected" : ""}>${m.title}</option>
        `).join("");
    } catch (err) {
        mileSelect.innerHTML = `<option value="">Error loading milestones</option>`;
    }
}

// Submit Task Form
async function submitTaskForm(event) {
    event.preventDefault();
    const id = document.getElementById("task-id").value;
    const milestoneVal = document.getElementById("task-mile-select").value;
    const payload = {
        taskCode: document.getElementById("task-code-input").value,
        initiativeId: parseInt(document.getElementById("task-init-select").value),
        milestoneId: milestoneVal ? parseInt(milestoneVal) : null,
        title: document.getElementById("task-title-input").value,
        description: document.getElementById("task-desc-input").value,
        priority: document.getElementById("task-priority-input").value,
        estimatedHours: parseInt(document.getElementById("task-est-hours").value),
        loggedHours: parseInt(document.getElementById("task-logged-hours").value || 0),
        dueDate: document.getElementById("task-due-date").value,
        status: document.getElementById("task-status-input").value
    };
    
    try {
        await apiCall(id ? `/api/v1/tasks/${id}` : "/api/v1/tasks", {
            method: id ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });
        showToast(`Task ${id ? "updated" : "created"} successfully!`, "success");
        closeActiveModal();
        loadTasks();
    } catch (err) {}
}

// Drag & Drop Kanban Operations
function handleDragStart(event, taskId) {
    event.dataTransfer.setData("text/plain", taskId);
}

function allowDrop(event) {
    event.preventDefault();
}

async function handleDrop(event, newStatus) {
    event.preventDefault();
    const taskId = event.dataTransfer.getData("text/plain");
    if (!taskId) return;
    
    try {
        await apiCall(`/api/v1/tasks/${taskId}/status?newStatus=${newStatus}`, { method: "PUT" });
        showToast("Task status updated!", "success");
        loadTasks();
    } catch (err) {}
}

// ACCOUNTS MANAGEMENT
async function loadAccounts() {
    const tableBody = document.getElementById("accounts-table-body");
    tableBody.innerHTML = `<tr><td colspan="6" class="text-center"><i class="bx bx-loader-alt bx-spin"></i> Loading...</td></tr>`;
    
    const role = document.getElementById("account-filter-role").value;
    try {
        const response = await apiCall(`/api/v1/accounts?role=${role}`);
        const accounts = response.content || response || [];
        
        if (accounts.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="6" class="text-center">No accounts found.</td></tr>`;
            return;
        }
        
        const isDirector = state.user.role === "PROJECT_DIRECTOR";
        
        tableBody.innerHTML = accounts.map(acc => `
            <tr>
                <td>${acc.id}</td>
                <td><strong>${acc.fullName || acc.email.split('@')[0]}</strong></td>
                <td>${acc.email}</td>
                <td><span class="status-tag info">${acc.domainRole.replace("_", " ")}</span></td>
                <td>
                    <span class="status-tag ${acc.isActive ? 'active' : 'on_hold'}">
                        ${acc.isActive ? 'Active' : 'Deactivated'}
                    </span>
                </td>
                <td>
                    ${isDirector ? `
                        <button class="btn btn-secondary btn-text" onclick="openAccountModal(${acc.id})" title="Edit">
                            <i class="bx bx-edit-alt"></i>
                        </button>
                        <button class="btn btn-secondary btn-text" onclick="toggleAccountStatus(${acc.id})" title="Toggle Active">
                            <i class="bx bx-power-off ${acc.isActive ? 'text-red' : 'text-green'}"></i>
                        </button>
                        <button class="btn btn-secondary btn-text text-red" onclick="deleteAccount(${acc.id})" title="Delete">
                            <i class="bx bx-trash"></i>
                        </button>
                    ` : 'None'}
                </td>
            </tr>
        `).join("");
    } catch (err) {
        tableBody.innerHTML = `<tr><td colspan="6" class="text-center text-red">Failed to load accounts.</td></tr>`;
    }
}

window.openAccountModal = function(id = null) {
    const form = document.getElementById("account-form");
    form.reset();
    
    const titleEl = document.getElementById("account-modal-title");
    const idEl = document.getElementById("account-id");
    const passwordInput = document.getElementById("acc-password");
    
    if (id) {
        titleEl.textContent = "Edit Account";
        idEl.value = id;
        passwordInput.placeholder = "Leave blank to keep current";
        passwordInput.required = false;
        
        apiCall(`/api/v1/accounts/${id}`).then(acc => {
            document.getElementById("acc-fullname").value = acc.fullName || "";
            document.getElementById("acc-email").value = acc.email;
            document.getElementById("acc-role").value = acc.domainRole;
        });
    } else {
        titleEl.textContent = "Provision Account";
        idEl.value = "";
        passwordInput.placeholder = "••••••••";
        passwordInput.required = true;
    }
    openModal("modal-account");
}

window.submitAccountForm = async function(event) {
    event.preventDefault();
    const id = document.getElementById("account-id").value;
    const password = document.getElementById("acc-password").value;
    
    const payload = {
        fullName: document.getElementById("acc-fullname").value,
        email: document.getElementById("acc-email").value,
        domainRole: document.getElementById("acc-role").value,
        ...(password && { password })
    };
    
    try {
        await apiCall(id ? `/api/v1/accounts/${id}` : "/api/v1/accounts/provision", {
            method: id ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });
        showToast(`Account ${id ? "updated" : "provisioned"} successfully!`, "success");
        closeActiveModal();
        loadAccounts();
    } catch (err) {}
}

window.toggleAccountStatus = async function(id) {
    try {
        await apiCall(`/api/v1/accounts/${id}/status`, { method: "PATCH" });
        showToast("Account status toggled!", "success");
        loadAccounts();
    } catch (err) {}
}

window.deleteAccount = async function(id) {
    if (!confirm("Are you sure you want to delete this account?")) return;
    try {
        await apiCall(`/api/v1/accounts/${id}`, { method: "DELETE" });
        showToast("Account deleted successfully.", "success");
        loadAccounts();
    } catch (err) {}
}

// SUBMISSIONS MANAGEMENT
async function loadSubmissions() {
    const tableBody = document.getElementById("submissions-table-body");
    tableBody.innerHTML = `<tr><td colspan="8" class="text-center"><i class="bx bx-loader-alt bx-spin"></i> Loading...</td></tr>`;
    
    try {
        const response = await apiCall("/api/v1/submissions");
        const submissions = response.content || response || [];
        
        if (submissions.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="8" class="text-center">No submissions found.</td></tr>`;
            return;
        }
        
        const isReviewer = state.user.role === "PROJECT_DIRECTOR" || state.user.role === "PROJECT_MANAGER";
        
        tableBody.innerHTML = submissions.map(sub => {
            const reviewerFeedback = sub.reviewerFeedback || "<span class='text-secondary'>None</span>";
            return `
                <tr>
                    <td>${sub.id}</td>
                    <td><strong>${sub.taskCode}</strong></td>
                    <td>${sub.contributorName || "Contributor"}</td>
                    <td>${sub.hoursSpent} hrs</td>
                    <td>${sub.submittedAt ? sub.submittedAt.split("T")[0] : "N/A"}</td>
                    <td><span class="status-tag ${sub.completionStatus.toLowerCase()}">${sub.completionStatus.replace("_", " ")}</span></td>
                    <td>
                        <div style="font-size: 0.85rem;">
                            <strong>Notes:</strong> ${sub.submissionNotes}<br/>
                            <strong>Feedback:</strong> ${reviewerFeedback}
                        </div>
                    </td>
                    <td>
                        ${isReviewer && sub.completionStatus === 'PENDING_REVIEW' ? `
                            <button class="btn btn-primary btn-text" onclick="openReviewModal(${sub.id})" title="Review Submission" style="padding: 2px 6px;">
                                <i class="bx bx-check-shield" style="font-size: 1.1rem"></i> Review
                            </button>
                        ` : '<span class="text-secondary">—</span>'}
                    </td>
                </tr>
            `;
        }).join("");
    } catch (err) {
        tableBody.innerHTML = `<tr><td colspan="8" class="text-center text-red">Failed to load submissions.</td></tr>`;
    }
}

window.openSubmissionModal = function(taskId, taskCodeTitle) {
    document.getElementById("submission-form").reset();
    document.getElementById("sub-task-id").value = taskId;
    document.getElementById("sub-task-label").textContent = `Submitting for: ${taskCodeTitle}`;
    openModal("modal-submission");
}

window.submitSubmissionForm = async function(event) {
    event.preventDefault();
    const taskId = document.getElementById("sub-task-id").value;
    const payload = {
        taskId: parseInt(taskId),
        contributorId: state.user.id,
        hoursSpent: parseInt(document.getElementById("sub-hours").value),
        submissionNotes: document.getElementById("sub-notes").value
    };
    
    try {
        await apiCall("/api/v1/submissions", {
            method: "POST",
            body: JSON.stringify(payload)
        });
        showToast("Task work submitted successfully!", "success");
        closeActiveModal();
        loadTasks();
    } catch (err) {}
}

window.openReviewModal = function(submissionId) {
    document.getElementById("review-form").reset();
    document.getElementById("review-submission-id").value = submissionId;
    openModal("modal-review");
}

window.submitReviewForm = async function(event) {
    event.preventDefault();
    const submissionId = document.getElementById("review-submission-id").value;
    const payload = {
        reviewerFeedback: document.getElementById("review-feedback").value,
        completionStatus: document.getElementById("review-status").value
    };
    
    try {
        await apiCall(`/api/v1/submissions/${submissionId}/review`, {
            method: "PUT",
            body: JSON.stringify(payload)
        });
        showToast("Submission review completed!", "success");
        closeActiveModal();
        loadSubmissions();
    } catch (err) {}
}

// App Initialization entry
document.addEventListener("DOMContentLoaded", () => {
    initApp();
});
