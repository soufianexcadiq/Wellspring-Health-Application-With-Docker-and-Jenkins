"use strict";

(() => {
  const STORAGE_KEY = "wellspring-dashboard-v1";
  const defaultState = {
    profile: {
      name: "",
      age: 30,
      sex: "female",
      height: 170,
      weight: 70,
      activity: 1.375,
      goal: "maintain",
      saved: false
    },
    history: []
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const round = (value, places = 0) => Number(value.toFixed(places));

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!saved || typeof saved !== "object") return structuredClone(defaultState);
      return {
        profile: { ...defaultState.profile, ...(saved.profile || {}) },
        history: Array.isArray(saved.history) ? saved.history.slice(0, 90) : []
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  let state = loadState();
  let toastTimer;

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getTargets(profile = state.profile) {
    const heightM = profile.height / 100;
    const bmi = profile.weight / (heightM * heightM);
    const sexAdjustment = profile.sex === "male" ? 5 : -161;
    const bmr = (10 * profile.weight) + (6.25 * profile.height) - (5 * profile.age) + sexAdjustment;
    const maintenance = bmr * Number(profile.activity);
    const goalAdjustment = profile.goal === "lose" ? -350 : profile.goal === "gain" ? 300 : 0;
    const calories = Math.max(1200, maintenance + goalAdjustment);
    const water = profile.weight * 0.035;
    return {
      bmi: round(bmi, 1),
      bmr: Math.round(bmr),
      maintenance: Math.round(maintenance),
      calories: Math.round(calories),
      water: round(water, 1)
    };
  }

  function getBmiLabel(bmi) {
    if (bmi < 18.5) return "Below the general reference range";
    if (bmi < 25) return "Within the general healthy range";
    if (bmi < 30) return "Above the general reference range";
    return "Well above the general reference range";
  }

  function scoreCheckin(entry) {
    const target = getTargets();
    const sleepScore = clamp(1 - Math.abs(Number(entry.sleep) - 8) / 5, 0, 1);
    const waterScore = clamp(Number(entry.water) / target.water, 0, 1);
    const movementScore = clamp(Number(entry.steps) / 8000, 0, 1);
    const activityScore = clamp(Number(entry.activeMinutes) / 30, 0, 1);
    const moodScore = clamp(Number(entry.mood) / 5, 0, 1);
    return Math.round((sleepScore * 25) + (waterScore * 20) + (movementScore * 20) + (activityScore * 15) + (moodScore * 20));
  }

  function localDateString(date = new Date()) {
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
  }

  function prettyDate(dateString, options = {}) {
    const date = new Date(`${dateString}T12:00:00`);
    return new Intl.DateTimeFormat(undefined, options).format(date);
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function setText(selector, value) {
    const element = $(selector);
    if (element) element.textContent = value;
  }

  function renderHeader() {
    const now = new Date();
    const hour = now.getHours();
    const period = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
    setText("#dayPeriod", period);
    setText("#todayLabel", new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(now));
    setText("#greetingName", state.profile.name ? `, ${state.profile.name}` : "");
  }

  function latestCheckin() {
    return [...state.history].sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  }

  function renderMetrics() {
    const target = getTargets();
    const latest = latestCheckin();
    setText("#bmiMetric", target.bmi.toFixed(1));
    setText("#bmiStatus", getBmiLabel(target.bmi));
    setText("#calorieMetric", target.calories.toLocaleString());
    setText("#calorieStatus", state.profile.goal === "lose" ? "Gentle loss estimate" : state.profile.goal === "gain" ? "Gradual gain estimate" : "Maintenance estimate");
    setText("#waterMetric", target.water.toFixed(1));
    setText("#waterStatus", `About ${Math.round(target.water * 4.23)} cups daily`);
    setText("#sleepMetric", latest ? Number(latest.sleep).toFixed(1) : "--");
    setText("#sleepStatus", latest ? `Logged ${prettyDate(latest.date, { month: "short", day: "numeric" })}` : "Log today's check-in");

    const today = state.history.find((entry) => entry.date === localDateString());
    const score = today ? scoreCheckin(today) : null;
    setText("#wellnessScore", score ?? "--");
    $("#scoreRing").style.setProperty("--score", score ?? 0);

    if (!state.profile.saved) {
      setText("#heroInsight", "Complete your profile and daily check-in to get a useful, personalized snapshot.");
    } else if (!today) {
      setText("#heroInsight", `Your targets are ready. A quick check-in will turn today's sleep, hydration, movement, and mood into one simple snapshot.`);
    } else if (score >= 80) {
      setText("#heroInsight", "You're building a balanced day. Protect what is already working and keep the next choice simple.");
    } else if (score >= 60) {
      setText("#heroInsight", "A solid foundation today. One small boost in your lowest area can make the day feel more balanced.");
    } else {
      setText("#heroInsight", "Today may need a gentler pace. Focus on one supportive action—not a perfect score.");
    }
  }

  function renderFocus() {
    const container = $("#focusList");
    const target = getTargets();
    const latest = latestCheckin();
    const sleepNote = latest && Number(latest.sleep) < 7
      ? "Your last entry was under 7 hours—try a consistent wind-down time."
      : "Aim for a regular sleep and wake window.";
    const items = [
      { icon: "◇", title: "Hydrate steadily", text: `Spread fluids across the day rather than catching up at night.`, value: `${target.water.toFixed(1)} L` },
      { icon: "⌁", title: "Fuel your goal", text: `A flexible daily starting point based on your profile.`, value: `${target.calories.toLocaleString()} kcal` },
      { icon: "☾", title: "Protect your sleep", text: sleepNote, value: "7–9 hrs" },
      { icon: "↗", title: "Move in small blocks", text: "Three 10-minute walks count just as much as one 30-minute block.", value: "30 min" }
    ];
    container.replaceChildren();
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "focus-item";
      const icon = document.createElement("span");
      icon.textContent = item.icon;
      const copy = document.createElement("div");
      const title = document.createElement("strong");
      const text = document.createElement("p");
      title.textContent = item.title;
      text.textContent = item.text;
      copy.append(title, text);
      const value = document.createElement("em");
      value.textContent = item.value;
      row.append(icon, copy, value);
      container.append(row);
    });
  }

  function renderProfile() {
    const p = state.profile;
    $("#profileName").value = p.name;
    $("#profileAge").value = p.age;
    $("#profileSex").value = p.sex;
    $("#profileHeight").value = p.height;
    $("#profileWeight").value = p.weight;
    $("#profileActivity").value = String(p.activity);
    const goalInput = $(`input[name="goal"][value="${p.goal}"]`, $("#profileForm"));
    if (goalInput) goalInput.checked = true;
  }

  function renderHistory() {
    const list = $("#historyList");
    list.replaceChildren();
    const entries = [...state.history].sort((a, b) => b.date.localeCompare(a.date));
    if (!entries.length) {
      const empty = document.createElement("div");
      empty.className = "history-empty";
      empty.innerHTML = "<span>○</span><p>No check-ins yet.<br>Start with how today feels.</p>";
      list.append(empty);
      return;
    }

    const moodWords = ["", "Low", "Rough", "Okay", "Good", "Great"];
    entries.slice(0, 8).forEach((entry) => {
      const item = document.createElement("div");
      item.className = "history-item";
      const date = document.createElement("div");
      date.className = "history-date";
      const day = document.createElement("strong");
      const month = document.createElement("span");
      day.textContent = prettyDate(entry.date, { day: "numeric" });
      month.textContent = prettyDate(entry.date, { month: "short" });
      date.append(day, month);
      const summary = document.createElement("div");
      summary.className = "history-summary";
      const title = document.createElement("strong");
      const details = document.createElement("span");
      title.textContent = moodWords[Number(entry.mood)] || "Check-in";
      details.textContent = `${entry.sleep}h sleep · ${entry.water}L water`;
      summary.append(title, details);
      const score = document.createElement("span");
      score.className = "history-score";
      score.textContent = `${scoreCheckin(entry)}/100`;
      item.append(date, summary, score);
      list.append(item);
    });
  }

  function lastSevenDays() {
    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const key = localDateString(date);
      days.push({
        key,
        label: new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date),
        entry: state.history.find((item) => item.date === key)
      });
    }
    return days;
  }

  function renderChart() {
    const canvas = $("#progressChart");
    const parent = canvas.parentElement;
    const rect = parent.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const padding = { top: 20, right: 14, bottom: 35, left: 36 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;
    const days = lastSevenDays();
    const values = days.map((day) => day.entry ? scoreCheckin(day.entry) : null);
    const actualValues = values.filter((value) => value !== null);
    $("#chartEmpty").hidden = actualValues.length > 0;

    ctx.clearRect(0, 0, width, height);
    ctx.font = "10px DM Sans, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    [0, 25, 50, 75, 100].forEach((tick) => {
      const y = padding.top + chartHeight - (tick / 100) * chartHeight;
      ctx.strokeStyle = "rgba(207,239,227,.075)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();
      ctx.fillStyle = "#70857d";
      ctx.fillText(String(tick), padding.left - 9, y);
    });

    const xFor = (index) => padding.left + (chartWidth * index / 6);
    ctx.textAlign = "center";
    days.forEach((day, index) => {
      ctx.fillStyle = "#70857d";
      ctx.fillText(day.label, xFor(index), height - 13);
    });

    if (!actualValues.length) {
      setText("#trendBadge", "Start tracking");
      return;
    }

    const points = values.map((value, index) => value === null ? null : ({ x: xFor(index), y: padding.top + chartHeight - (value / 100) * chartHeight, value }));
    const gradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartHeight);
    gradient.addColorStop(0, "rgba(118,230,181,.22)");
    gradient.addColorStop(1, "rgba(118,230,181,0)");

    const presentPoints = points.filter(Boolean);
    if (presentPoints.length > 1) {
      ctx.beginPath();
      ctx.moveTo(presentPoints[0].x, padding.top + chartHeight);
      presentPoints.forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.lineTo(presentPoints[presentPoints.length - 1].x, padding.top + chartHeight);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.beginPath();
      presentPoints.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
      ctx.strokeStyle = "#76e6b5";
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.stroke();
    }

    presentPoints.forEach((point) => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#10211c";
      ctx.fill();
      ctx.strokeStyle = "#76e6b5";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    });

    if (actualValues.length > 1) {
      const change = actualValues[actualValues.length - 1] - actualValues[0];
      setText("#trendBadge", change > 2 ? `↑ ${change} points` : change < -2 ? `↓ ${Math.abs(change)} points` : "Steady this week");
    } else {
      setText("#trendBadge", "First check-in saved");
    }
  }

  function renderAll() {
    renderHeader();
    renderProfile();
    renderMetrics();
    renderFocus();
    renderHistory();
    requestAnimationFrame(renderChart);
  }

  function syncCalculatorDefaults() {
    const p = state.profile;
    const forms = {
      bmiForm: { height: p.height, weight: p.weight },
      calorieForm: { age: p.age, sex: p.sex, height: p.height, weight: p.weight, activity: String(p.activity) },
      hydrationForm: { weight: p.weight }
    };
    Object.entries(forms).forEach(([id, values]) => {
      const form = document.getElementById(id);
      Object.entries(values).forEach(([name, value]) => {
        if (form.elements[name]) form.elements[name].value = value;
      });
    });
  }

  $("#profileForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    state.profile = {
      name: String(form.get("name") || "").trim(),
      age: Number(form.get("age")),
      sex: String(form.get("sex")),
      height: Number(form.get("height")),
      weight: Number(form.get("weight")),
      activity: Number(form.get("activity")),
      goal: String(form.get("goal")),
      saved: true
    };
    saveState();
    syncCalculatorDefaults();
    renderAll();
    setText("#profileMessage", "Profile saved. Your estimates have been refreshed.");
    showToast("Profile and targets updated");
  });

  $("#bmiForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const height = Number(form.get("height")) / 100;
    const bmi = Number(form.get("weight")) / (height * height);
    const result = $("#bmiResult");
    $("strong", result).textContent = bmi.toFixed(1);
    $("small", result).textContent = getBmiLabel(bmi);
  });

  $("#calorieForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const adjustment = form.get("sex") === "male" ? 5 : -161;
    const bmr = (10 * Number(form.get("weight"))) + (6.25 * Number(form.get("height"))) - (5 * Number(form.get("age"))) + adjustment;
    const calories = Math.round(bmr * Number(form.get("activity")));
    const result = $("#calorieResult");
    $("strong", result).textContent = `${calories.toLocaleString()} kcal`;
    $("small", result).textContent = `Estimated resting need: ${Math.round(bmr).toLocaleString()} kcal`;
  });

  $("#hydrationForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const liters = (Number(form.get("weight")) * 0.035) + (Number(form.get("exercise")) * 0.012) + Number(form.get("climate"));
    const result = $("#hydrationResult");
    $("strong", result).textContent = `${liters.toFixed(1)} L`;
    $("small", result).textContent = `About ${Math.round(liters * 4.23)} cups from drinks`;
  });

  const dialog = $("#checkinDialog");
  function openCheckin() {
    const form = $("#checkinForm");
    form.reset();
    $("#checkinDate").value = localDateString();
    $("#checkinDate").max = localDateString();
    const today = state.history.find((entry) => entry.date === localDateString());
    if (today) {
      form.elements.mood.value = today.mood;
      form.elements.sleep.value = today.sleep;
      form.elements.water.value = today.water;
      form.elements.steps.value = today.steps;
      form.elements.activeMinutes.value = today.activeMinutes;
      form.elements.note.value = today.note || "";
    }
    dialog.showModal();
  }

  $("#openCheckinButton").addEventListener("click", openCheckin);
  $("#progressCheckinButton").addEventListener("click", openCheckin);

  $("#checkinForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.submitter?.value === "cancel") {
      dialog.close();
      return;
    }
    const form = new FormData(event.currentTarget);
    const entry = {
      date: String(form.get("date")),
      mood: Number(form.get("mood")),
      sleep: Number(form.get("sleep")),
      water: Number(form.get("water")),
      steps: Number(form.get("steps")),
      activeMinutes: Number(form.get("activeMinutes")),
      note: String(form.get("note") || "").trim()
    };
    const existingIndex = state.history.findIndex((item) => item.date === entry.date);
    if (existingIndex >= 0) state.history[existingIndex] = entry;
    else state.history.push(entry);
    state.history = state.history.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 90);
    saveState();
    dialog.close();
    renderAll();
    showToast(existingIndex >= 0 ? "Check-in updated" : "Check-in saved—nice work showing up");
  });

  function assistantReply(question) {
    const q = question.toLowerCase();
    const target = getTargets();
    const urgent = ["chest pain", "can't breathe", "cannot breathe", "severe bleeding", "overdose", "suicide", "kill myself", "emergency"];
    if (urgent.some((phrase) => q.includes(phrase))) {
      return "This could need immediate help. Please contact your local emergency service now or ask someone nearby to help you. I’m only an educational guide and can’t assess emergencies.";
    }
    if (/(symptom|diagnos|medicine|medication|treatment|disease|sick)/.test(q)) {
      return "I can’t diagnose symptoms or recommend treatment. A licensed clinician or pharmacist can consider your full history safely. If symptoms are sudden, severe, or worsening, seek urgent medical care.";
    }
    if (/(sleep|insomnia|tired|bed)/.test(q)) {
      return "For steadier sleep, keep your wake time consistent, dim lights in the last hour, and avoid caffeine late in the day. Most adults generally aim for 7–9 hours. If sleep trouble persists or affects daily life, speak with a healthcare professional.";
    }
    if (/(water|hydrat|drink)/.test(q)) {
      return `Your current dashboard estimate is about ${target.water.toFixed(1)} L of fluids daily before extra heat or exercise. Sip through the day and use thirst plus pale-yellow urine as practical cues. Medical conditions can change fluid needs, so follow clinician advice if that applies.`;
    }
    if (/(bmi|body mass|weight)/.test(q)) {
      return `Your estimated BMI is ${target.bmi.toFixed(1)}. BMI is a broad screening ratio of weight to height—not a diagnosis—and it cannot distinguish muscle, fat distribution, pregnancy, or individual health context. Trends and other health measures matter more than one number.`;
    }
    if (/(calorie|energy|food|eat|diet)/.test(q)) {
      return `Your profile gives an estimated target of about ${target.calories.toLocaleString()} kcal per day for your selected goal. Treat it as a starting range, not a hard ceiling; appetite, training, health, and tracking error all matter. Build meals around protein, fiber-rich plants, and foods you enjoy.`;
    }
    if (/(stress|anxious|anxiety|overwhelm|calm)/.test(q)) {
      return "Try a two-minute reset: unclench your jaw, lower your shoulders, and make each exhale slightly longer than the inhale. Then choose one small task. If anxiety feels intense, persistent, or unsafe, reach out to a mental-health professional or trusted person.";
    }
    if (/(exercise|movement|steps|workout|active)/.test(q)) {
      return "Movement can be accumulated in small pieces. Start with a 10-minute walk, a few mobility breaks, or an activity you genuinely like. Build gradually; sharp pain, faintness, or unusual shortness of breath are reasons to stop and seek professional advice.";
    }
    if (/(score|dashboard|number|result)/.test(q)) {
      return "The daily balance score combines sleep, hydration, steps, active minutes, and mood. It is a reflection tool—not a medical score. Use it to spot patterns over several days, never to judge a single difficult day.";
    }
    if (/(hello|hey|hi|help)/.test(q)) {
      return "Hello! Pick one area—sleep, hydration, movement, stress, BMI, or calories—and I’ll give you a practical explanation and a small next step.";
    }
    return "I’m best at general questions about sleep, hydration, movement, stress, BMI, calories, and the numbers on this dashboard. Try asking, “What does my wellness score mean?”";
  }

  function addMessage(text, type) {
    const message = document.createElement("div");
    message.className = `message ${type === "user" ? "user-message" : "assistant-message"}`;
    if (type !== "user") {
      const avatar = document.createElement("span");
      avatar.className = "message-avatar";
      avatar.textContent = "✦";
      message.append(avatar);
    }
    const bubble = document.createElement("div");
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    bubble.append(paragraph);
    message.append(bubble);
    $("#chatMessages").append(message);
    $("#chatMessages").scrollTop = $("#chatMessages").scrollHeight;
  }

  function askAssistant(question) {
    const clean = question.trim();
    if (!clean) return;
    addMessage(clean, "user");
    setTimeout(() => addMessage(assistantReply(clean), "assistant"), 260);
  }

  $("#chatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#chatInput");
    askAssistant(input.value);
    input.value = "";
  });
  $("#suggestionRow").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-question]");
    if (button) askAssistant(button.dataset.question);
  });
  $("#clearChatButton").addEventListener("click", () => {
    $("#chatMessages").replaceChildren();
    addMessage("Conversation cleared. What wellness topic would you like to explore?", "assistant");
  });

  $("#profileShortcut").addEventListener("click", () => $("#profilePanel").scrollIntoView({ behavior: "smooth", block: "center" }));
  $("#menuButton").addEventListener("click", () => {
    const sidebar = $("#sidebar");
    const open = sidebar.classList.toggle("open");
    $("#menuButton").setAttribute("aria-expanded", String(open));
  });
  $$(".nav-link").forEach((link) => link.addEventListener("click", () => {
    $("#sidebar").classList.remove("open");
    $("#menuButton").setAttribute("aria-expanded", "false");
  }));

  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      $$(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.section === entry.target.id));
    });
  }, { rootMargin: "-25% 0px -65% 0px" });
  $$(".dashboard-section").forEach((section) => sectionObserver.observe(section));

  $("#exportButton").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...state }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `wellspring-data-${localDateString()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast("Your data export is ready");
  });

  $("#resetButton").addEventListener("click", () => {
    if (!window.confirm("Reset your profile and all check-ins on this device? This cannot be undone.")) return;
    state = structuredClone(defaultState);
    saveState();
    syncCalculatorDefaults();
    renderAll();
    setText("#profileMessage", "");
    showToast("Dashboard reset");
  });

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(renderChart, 120);
  });

  syncCalculatorDefaults();
  renderAll();
})();
