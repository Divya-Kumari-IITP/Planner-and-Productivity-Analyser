function addTask(task) {
    if (!task || typeof task !== "object") {
        return false;
    }

    if (typeof task.title !== "string" || !task.title.trim()) {
        return false;
    }

    if (task.priority && !["High", "Medium", "Low"].includes(task.priority)) {
        return false;
    }

    let tasks = loadData(STORAGE_KEYS.tasks);

    let newTask = {
        id: Date.now(),
        title: task.title,
        description: task.description || "",
        priority: task.priority || "Medium",
        deadline: task.deadline || "",
        status: "Pending",
        createdAt: new Date().toISOString()
    };

    if (!newTask.title || newTask.title.trim().length === 0) {
        return false;
    }

    tasks.push(newTask);

    return saveData(STORAGE_KEYS.tasks, tasks);
}

// All Tasks
function getTasks() {
    return loadData(STORAGE_KEYS.tasks);
}

// Edit Task
function editTask(id, updatedDetails) {
    let tasks = getTasks();

    let updatedTasks = tasks.map(task => 
        task.id === id
            ? { ...task, ...updatedDetails }
            : task
    );

    return saveData(STORAGE_KEYS.tasks, updatedTasks);
}

// Delete Task
function removeTask(id) {
    let tasks = getTasks();

    let updatedTasks = tasks.filter(task => task.id !== id);

    return saveData(STORAGE_KEYS.tasks, updatedTasks);
}

// Mark Completed Task
function completeTask(id) {
    return editTask(id, { status: "Completed" });
}