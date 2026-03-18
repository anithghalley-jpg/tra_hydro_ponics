// IMPORTANT: Replace this URL with your deployed Google Apps Script Web App URL
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzyFZVEs2zA-C96lCad-yLLLgyA31VY-laKJDA3wYR683cfZkbt_sqltsoE1W65v9MMtQ/exec";

document.addEventListener("DOMContentLoaded", () => {
    // Attempt to load from sheets immediately.
    // NOTE: SCRIPT_URL must be updated for this to work.
    if (SCRIPT_URL.includes("YOUR_SCRIPT_ID_HERE")) {
        const statusEl = document.getElementById("connection-status");
        statusEl.textContent = "Error: Please configure SCRIPT_URL in script.js";
        statusEl.className = "connection error";
        return;
    }

    fetchInitialState();

    // Auto-refresh state every 5 seconds to sync with hardware polling
    setInterval(fetchInitialState, 5000);
});

let isFetching = false;
let relayStates = {}; // Cache to avoid UI flapping

async function fetchInitialState() {
    if (isFetching) return;
    isFetching = true;
    try {
        const response = await fetch(SCRIPT_URL);
        const json = await response.json();

        if (json.status === "success") {
            document.getElementById("connection-status").textContent = "Connected (Syncing with GS)";
            document.getElementById("connection-status").className = "connection connected";

            const grid = document.getElementById("relay-grid");

            // First time render vs Update
            if (grid.classList.contains("hidden")) {
                renderGrid(json.data);
                grid.classList.remove("hidden");
            } else {
                updateGrid(json.data);
            }
        }
    } catch (err) {
        console.error("Fetch Error:", err);
        // We do not overwrite UI state on fetch failure, keep last known UI state
    } finally {
        isFetching = false;
    }
}

function renderGrid(data) {
    const grid = document.getElementById("relay-grid");
    grid.innerHTML = ""; // Clear

    // data is an object: { "Pump": "ON", "Fan": "OFF", ... }
    for (const [relayName, state] of Object.entries(data)) {
        relayStates[relayName] = state; // Cache

        const safeId = relayName.replace(/\s+/g, '-');
        const isChecked = state === "ON" ? "checked" : "";
        const indicatorClass = state === "ON" ? "on" : "off";

        const cardHTML = `
            <div class="card" id="card-${safeId}">
                <div class="card-header">
                    <h3>${relayName}</h3>
                    <div class="indicator ${indicatorClass}" id="ind-${safeId}"></div>
                </div>
                <label class="switch">
                    <input type="checkbox" id="chk-${safeId}" ${isChecked} 
                        onchange="toggleRelay('${relayName}', this.checked)">
                    <span class="slider round"></span>
                </label>
                <div class="feedback-msg" id="msg-${safeId}">Updated!</div>
            </div>
        `;
        grid.insertAdjacentHTML("beforeend", cardHTML);
    }
}

function updateGrid(data) {
    for (const [relayName, state] of Object.entries(data)) {
        // Only update UI if we are not actively trying to change it, 
        // to prevent toggle bouncing mid-flight
        if (relayStates[relayName] !== state) {
            relayStates[relayName] = state;

            const safeId = relayName.replace(/\s+/g, '-');
            const toggle = document.getElementById(`chk-${safeId}`);
            const indicator = document.getElementById(`ind-${safeId}`);

            if (toggle) toggle.checked = (state === "ON");
            if (indicator) {
                indicator.className = `indicator ${state === "ON" ? "on" : "off"}`;
            }
        }
    }
}

async function toggleRelay(relayName, isChecked) {
    const safeId = relayName.replace(/\s+/g, '-');
    const newState = isChecked ? "ON" : "OFF";
    const msgEl = document.getElementById(`msg-${safeId}`);
    const indicator = document.getElementById(`ind-${safeId}`);

    // Optimistic UI updates
    indicator.className = `indicator ${isChecked ? "on" : "off"}`;
    relayStates[relayName] = newState; // Update local cache

    try {
        const targetUrl = `${SCRIPT_URL}?relay=${encodeURIComponent(relayName)}&state=${newState}`;
        const response = await fetch(targetUrl);
        const json = await response.json();

        if (json.status === "success") {
            msgEl.textContent = "Sent to GS";
            msgEl.classList.add("show");
            setTimeout(() => msgEl.classList.remove("show"), 2000);
        } else {
            // Revert on Logical Error
            revertToggle(relayName, safeId, !isChecked);
        }
    } catch (err) {
        console.error("Toggle Error:", err);
        // Revert on Network Error
        revertToggle(relayName, safeId, !isChecked);
    }
}

function revertToggle(relayName, safeId, revertStateValue) {
    const msgEl = document.getElementById(`msg-${safeId}`);
    const toggle = document.getElementById(`chk-${safeId}`);
    const indicator = document.getElementById(`ind-${safeId}`);

    relayStates[relayName] = revertStateValue ? "ON" : "OFF";
    toggle.checked = revertStateValue;
    indicator.className = `indicator ${revertStateValue ? "on" : "off"}`;

    msgEl.textContent = "Error! Reverted.";
    msgEl.style.color = "var(--status-off)";
    msgEl.classList.add("show");
    setTimeout(() => {
        msgEl.classList.remove("show");
        msgEl.style.color = "var(--text-muted)";
    }, 2000);
}
