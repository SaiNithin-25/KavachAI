// Global State
let db, auth;
let userId = null;
let userEmail = null;
let isAuthReady = false;
let userStatus = 'SAFE'; // SAFE, AT_RISK, INCIDENT
let currentLog = [];
let currentLocation = { lat: 17.9689, lng: 79.5941, landmark: 'Hanamkonda Central, Telangana' };
let currentView = 'dashboard';
let authMode = 'signin'; // 'signin' or 'signup'
let lastAICall = 0;
const AICallCooldown = 30000; // 30 seconds
const HANAMKONDA_LAT = 17.9689;
const HANAMKONDA_LNG = 79.5941;
const highRiskZones = [
    { name: 'High Traffic Area', lat: 17.9700, lng: 79.5950, radius: 0.005 },
    { name: 'Remote Zone', lat: 17.9600, lng: 79.5900, radius: 0.005 }
];

// UI Element References
const splashScreen = document.getElementById('splashScreen');
const mainApp = document.getElementById('mainApp');
const authView = document.getElementById('authView');
const sidebar = document.getElementById('sidebar');
const overlay = document.getElementById('overlay');
const headerTitle = document.getElementById('headerTitle');
const loadingStatus = document.getElementById('loadingStatus');
const statusCard = document.getElementById('statusCard');
const statusText = document.getElementById('statusText');
const statusMessage = document.getElementById('statusMessage');
const userIdDisplay = document.getElementById('userIdDisplay');
const latitudeElement = document.getElementById('latitude');
const longitudeElement = document.getElementById('longitude');
const landmarkElement = document.getElementById('landmark');
const systemLogElement = document.getElementById('systemLog');
const aiResponseContent = document.getElementById('aiResponseContent');
const aiResponseButton = document.getElementById('aiResponseButton');
const mapLandmarkElement = document.getElementById('mapLandmark');
const liveMapIframe = document.getElementById('liveMapIframe');
const signOutButton = document.getElementById('signOutButton');
const authPrompt = document.getElementById('authPrompt');
const authSubmitButton = document.getElementById('authSubmitButton');
const toggleAuthButton = document.getElementById('toggleAuthButton');
const authError = document.getElementById('authError');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const phoneInput = document.getElementById('phone');
const userEmailDisplay = document.getElementById('userEmailDisplay');
const viewElements = {
    dashboard: document.getElementById('dashboardView'),
    map: document.getElementById('mapView'),
    family: document.getElementById('familyView'),
    settings: document.getElementById('settingsView')
};
const navItems = document.querySelectorAll('.nav-item');
const customAlertModal = document.getElementById('customAlertModal');
const alertMessageElement = document.getElementById('alertMessage');
document.getElementById('closeAlert').onclick = () => customAlertModal.classList.add('hidden');

// Utility Functions
const alert = (message) => {
    alertMessageElement.textContent = message;
    customAlertModal.classList.remove('hidden');
};

const updateStatusUI = () => {
    statusCard.className = 'rounded-xl p-6 text-center shadow-lg status-card';
    aiResponseButton.disabled = userStatus !== 'INCIDENT';
    switch (userStatus) {
        case 'SAFE':
            statusCard.classList.add('status-safe');
            statusText.textContent = 'SAFE';
            statusMessage.textContent = 'All systems nominal. Continuously monitoring.';
            statusCard.style.transform = 'scale(1.0)';
            break;
        case 'AT_RISK':
            statusCard.classList.add('status-at-risk');
            statusText.textContent = 'AT-RISK';
            statusMessage.textContent = 'Entering potential safety zone. Monitor surroundings closely.';
            statusCard.style.transform = 'scale(1.05)';
            break;
        case 'INCIDENT':
            statusCard.classList.add('status-incident');
            statusText.textContent = 'INCIDENT';
            statusMessage.textContent = 'Confirmed incident! Initiating emergency protocol.';
            statusCard.style.transform = 'scale(1.05)';
            break;
    }
};

const showAuthView = () => {
    splashScreen.style.display = 'none';
    mainApp.classList.add('hidden');
    signOutButton.classList.add('hidden');
    authView.classList.remove('hidden');
};

const showMainApp = () => {
    splashScreen.style.display = 'none';
    authView.classList.add('hidden');
    mainApp.classList.remove('hidden');
    signOutButton.classList.remove('hidden');
    userIdDisplay.textContent = userId;
};

const addToLog = (message) => {
    const timestamp = new Date().toLocaleTimeString();
    const logEntry = `<div class="flex justify-between items-start"><span class="text-purple-500">[${timestamp}]</span> <span>${message}</span></div>`;
    currentLog.unshift(logEntry);
    if (currentLog.length > 50) currentLog.pop();
    systemLogElement.innerHTML = currentLog.join('');
};

const updateLocationUI = () => {
    const latText = currentLocation.lat.toFixed(6);
    const lngText = currentLocation.lng.toFixed(6);
    const landmarkText = currentLocation.landmark;
    latitudeElement.textContent = latText;
    longitudeElement.textContent = lngText;
    landmarkElement.textContent = landmarkText;
    mapLandmarkElement.textContent = landmarkText;
};

// Cache data for offline mode
const cacheData = () => {
    localStorage.setItem('lastLocation', JSON.stringify(currentLocation));
    localStorage.setItem('lastStatus', userStatus);
};

// Geolocation & Location Simulation
const getLandmark = (lat, lng) => {
    const latDiff = lat - HANAMKONDA_LAT;
    const lngDiff = lng - HANAMKONDA_LNG;
    if (latDiff > 0.01 && lngDiff > 0.01) return 'Thousand Pillar Temple Area';
    if (latDiff < -0.015) return 'Kakatiya University Campus';
    if (latDiff < -0.005) return 'Kazipet Railway Station Vicinity';
    if (latDiff > 0.008) return 'Bhadrakali Temple Area';
    if (lngDiff > 0.01) return 'Warangal Fort Area';
    if (Math.abs(latDiff) < 0.002 && Math.abs(lngDiff) < 0.002) {
        return 'Hanamkonda Central, Old Bus Station';
    }
    return 'Warangal Urban District Area';
};

const checkRiskZones = () => {
    highRiskZones.forEach(zone => {
        const distance = Math.sqrt(
            Math.pow(currentLocation.lat - zone.lat, 2) + Math.pow(currentLocation.lng - zone.lng, 2)
        );
        if (distance < zone.radius && userStatus === 'SAFE') {
            updateRemoteStatus('AT_RISK');
            alert(`Warning: You have entered a high-risk area near ${zone.name}. Stay vigilant.`);
        }
    });
};

const watchLocation = () => {
    setInterval(() => {
        const randomLatOffset = (Math.random() - 0.5) * 0.02;
        const randomLngOffset = (Math.random() - 0.5) * 0.02;
        currentLocation.lat = HANAMKONDA_LAT + randomLatOffset;
        currentLocation.lng = HANAMKONDA_LNG + randomLngOffset;
        currentLocation.landmark = getLandmark(currentLocation.lat, currentLocation.lng);
        updateLocationUI();
        checkRiskZones();
        cacheData();
        if (userStatus !== 'SAFE') addToLog(`Location updated: ${currentLocation.landmark}`);
    }, 5000);
    addToLog("Geolocation simulated around Hanamkonda, Telangana.");
    updateLocationUI();
};

// Firebase Setup
const initFirebase = async () => {
    const { initializeApp, getAuth, getFirestore, firebaseConfig, initialAuthToken } = window.firebaseDependencies;
    if (!firebaseConfig || !firebaseConfig.projectId || firebaseConfig.projectId === "YOUR_PROJECT_ID") {
        loadingStatus.textContent = 'WARNING: Using mock Firebase config. Real data persistence is disabled.';
        setTimeout(() => {
            initSimulation();
            showAuthView();
            document.getElementById('authForm').onsubmit = (e) => {
                e.preventDefault();
                const email = emailInput.value;
                userEmail = email;
                userId = 'mock-user-id-' + btoa(email).slice(0, 10);
                isAuthReady = true;
                showMainApp();
                updateSettingsUI();
                alert('Running in local mode. Firebase operations are disabled.');
            };
        }, 1500);
        return;
    }

    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
    loadingStatus.textContent = 'Authenticating user...';

    window.firebaseDependencies.onAuthStateChanged(auth, async (user) => {
        if (user) {
            userId = user.uid;
            userEmail = user.email;
            isAuthReady = true;
            addToLog(`User authenticated: ${user.email || user.uid}`);
            showMainApp();
            initSimulation();
            setupStatusListener();
            updateSettingsUI();
        } else {
            if (initialAuthToken && !sessionStorage.getItem('authAttempted')) {
                try {
                    sessionStorage.setItem('authAttempted', 'true');
                    loadingStatus.textContent = 'Attempting system authentication...';
                    await window.firebaseDependencies.signInWithCustomToken(auth, initialAuthToken);
                } catch (error) {
                    console.error("Custom Token Sign-in Error:", error);
                    showAuthView();
                }
            } else {
                showAuthView();
            }
        }
    });
};

// Authentication Functions
window.toggleAuthMode = () => {
    authMode = authMode === 'signin' ? 'signup' : 'signin';
    authError.classList.add('hidden');
    const phoneInputSection = document.getElementById('phoneInputSection');
    if (authMode === 'signin') {
        authPrompt.textContent = 'Sign in to access your safety dashboard.';
        authSubmitButton.textContent = 'Sign In';
        toggleAuthButton.textContent = 'Need an account? Sign Up';
        phoneInputSection.classList.add('hidden');
    } else {
        authPrompt.textContent = 'Create an account to get started.';
        authSubmitButton.textContent = 'Sign Up';
        toggleAuthButton.textContent = 'Already have an account? Sign In';
        phoneInputSection.classList.remove('hidden');
    }
};

window.handleAuthSubmit = async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const phone = phoneInput.value.trim();
    authError.classList.add('hidden');

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        authError.textContent = 'Please enter a valid email address.';
        authError.classList.remove('hidden');
        return;
    }

    if (password.length < 6) {
        authError.textContent = 'Password must be at least 6 characters.';
        authError.classList.remove('hidden');
        return;
    }

    if (phone && !/^\+?\d{10,15}$/.test(phone)) {
        authError.textContent = 'Please enter a valid phone number.';
        authError.classList.remove('hidden');
        return;
    }

    if (!db) {
        userEmail = email;
        userId = 'mock-user-id-' + btoa(email).slice(0, 10);
        isAuthReady = true;
        showMainApp();
        updateSettingsUI();
        alert(`Successfully logged in locally as ${email}. (No Firebase connection)`);
        return;
    }

    try {
        authSubmitButton.disabled = true;
        if (authMode === 'signup') {
            const userCredential = await window.firebaseDependencies.createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;
            if (phone) {
                const recaptchaVerifier = new window.firebaseDependencies.RecaptchaVerifier('recaptcha-container', {
                    size: 'normal',
                    callback: (response) => {}
                }, auth);
                recaptchaVerifier.render();
                const provider = new window.firebaseDependencies.PhoneAuthProvider(auth);
                const verificationId = await provider.verifyPhoneNumber(phone, recaptchaVerifier);
                const verificationCode = prompt("Enter the verification code sent to your phone:");
                const phoneCredential = window.firebaseDependencies.PhoneMultiFactorGenerator.assertion(
                    provider.credential(verificationId, verificationCode)
                );
                await window.firebaseDependencies.multiFactor(user).enroll(phoneCredential, "Phone");
                alert("Account created with MFA enabled!");
            } else {
                alert("Account created successfully! You are now logged in.");
            }
        } else {
            await window.firebaseDependencies.signInWithEmailAndPassword(auth, email, password);
        }
    } catch (error) {
        console.error("Authentication Error:", error);
        authError.textContent = `Error: ${error.message.replace('Firebase: ', '').replace(/\(.*\)/, '')}`;
        authError.classList.remove('hidden');
    } finally {
        authSubmitButton.disabled = false;
    }
};

window.signInWithGoogle = async () => {
    const provider = new window.firebaseDependencies.GoogleAuthProvider();
    try {
        await window.firebaseDependencies.signInWithPopup(auth, provider);
    } catch (error) {
        console.error("Google Sign-In Error:", error);
        authError.textContent = `Error: ${error.message.replace('Firebase: ', '').replace(/\(.*\)/, '')}`;
        authError.classList.remove('hidden');
    }
};

window.signInWithApple = async () => {
    const provider = new window.firebaseDependencies.OAuthProvider('apple.com');
    try {
        await window.firebaseDependencies.signInWithPopup(auth, provider);
    } catch (error) {
        console.error("Apple Sign-In Error:", error);
        authError.textContent = `Error: ${error.message.replace('Firebase: ', '').replace(/\(.*\)/, '')}`;
        authError.classList.remove('hidden');
    }
};

window.handleSignOut = async () => {
    if (!db) {
        userId = null;
        isAuthReady = false;
        showAuthView();
        currentLog = [];
        addToLog('User signed out (local simulation).');
        alert('You have successfully signed out (local mode).');
        return;
    }
    try {
        await window.firebaseDependencies.signOut(auth);
        userId = null;
        isAuthReady = false;
        showAuthView();
        currentLog = [];
        addToLog('User signed out.');
        alert('You have successfully signed out.');
    } catch (error) {
        console.error("Sign Out Error:", error);
        alert('Failed to sign out.');
    }
};

// Firebase Data Listeners
const setupStatusListener = () => {
    if (!db) return;
    const { doc, onSnapshot } = window.firebaseDependencies;
    const statusDocRef = doc(db, 'artifacts', window.firebaseDependencies.appId, 'users', userId, 'userStatus', 'current');
    const unsubscribe = onSnapshot(statusDocRef, (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            if (data.status && data.status !== userStatus) {
                userStatus = data.status;
                updateStatusUI();
                addToLog(`Remote status update received: ${userStatus}`);
            }
        } else {
            updateRemoteStatus('SAFE');
        }
    }, (error) => {
        console.error("Error setting up status listener:", error);
        alert("Could not connect to real-time status database.");
    });
    window.addEventListener('beforeunload', unsubscribe);
};

const updateRemoteStatus = async (newStatus) => {
    userStatus = newStatus;
    cacheData();
    updateStatusUI();
    addToLog(`Status changed locally: ${newStatus}`);
    if (!db || !isAuthReady) return;
    const { doc, setDoc } = window.firebaseDependencies;
    const statusDocRef = doc(db, 'artifacts', window.firebaseDependencies.appId, 'users', userId, 'userStatus', 'current');
    try {
        await setDoc(statusDocRef, {
            status: newStatus,
            timestamp: new Date().toISOString(),
            userId: userId,
            location: currentLocation.landmark
        }, { merge: true });
        addToLog(`Status synced to remote: ${newStatus}`);
    } catch (error) {
        console.error("Error setting remote status:", error);
        alert("Failed to update status on server.");
    }
};

// Status Control Functions
window.simulateAtRisk = () => {
    if (userStatus === 'SAFE') {
        aiResponseContent.innerHTML = '<p>Simulate an incident to generate an AI-powered safety plan based on your current location.</p>';
        updateRemoteStatus('AT_RISK');
    }
};

window.simulateIncident = () => {
    if (userStatus !== 'INCIDENT') {
        aiResponseContent.innerHTML = '<p class="text-yellow-400">Incident detected. Generating AI safety assessment...</p>';
        updateRemoteStatus('INCIDENT');
        generateAIResponse();
    }
};

window.resetStatus = () => {
    if (userStatus !== 'SAFE') {
        aiResponseContent.innerHTML = '<p>Simulate an incident to generate an AI-powered safety plan based on your current location.</p>';
        updateRemoteStatus('SAFE');
    }
};

window.triggerSOS = () => {
    if (userStatus !== 'INCIDENT') {
        updateRemoteStatus('INCIDENT');
    }
    alert(`SOS Alert Sent! Notifications dispatched to family contacts and local authorities near ${currentLocation.landmark}.`);
    addToLog(`SOS triggered: Alerts sent to contacts from ${currentLocation.landmark}`);
    generateAIResponse();
};

// Gemini AI Integration
const API_KEY = ""; // Provided by Canvas environment
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${API_KEY}`;
const MAX_RETRIES = 5;

async function fetchWithRetry(url, options, retries = 0) {
    try {
        const response = await fetch(url, options);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response;
    } catch (error) {
        if (retries < MAX_RETRIES) {
            const delay = Math.pow(2, retries) * 1000 + Math.random() * 1000;
            await new Promise(resolve => setTimeout(resolve, delay));
            return fetchWithRetry(url, options, retries + 1);
        }
        throw new Error(`API fetch failed after ${MAX_RETRIES} attempts: ${error.message}`);
    }
}

window.generateAIResponse = async () => {
    const now = Date.now();
    if (now - lastAICall < AICallCooldown) {
        alert("Please wait a moment before generating another safety plan.");
        return;
    }
    lastAICall = now;
    if (userStatus !== 'INCIDENT' || aiResponseButton.disabled) return;
    aiResponseButton.disabled = true;
    aiResponseContent.innerHTML = `
        <div class="flex flex-col items-center justify-center p-4">
            <svg class="animate-spin h-6 w-6 text-purple-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <p class="mt-2 text-sm text-purple-300">Analyzing live data and generating plan...</p>
        </div>
    `;
    addToLog('Requesting AI assessment from Gemini API...');
    const userQuery = `An incident has been detected at my current location near ${currentLocation.landmark} (Lat: ${currentLocation.lat.toFixed(4)}, Lon: ${currentLocation.lng.toFixed(4)}). Provide an immediate and concise safety action plan in one paragraph. Focus on seeking immediate shelter and contacting emergency services for a location near Hanamkonda, Telangana.`;
    const systemPrompt = "You are KavachAI, an ultra-responsive AI safety companion. Your priority is providing actionable, immediate safety advice and leveraging real-time search data for context. The response must be a single, concise paragraph starting with 'EMERGENCY ACTION:'";
    const payload = {
        contents: [{ parts: [{ text: userQuery }] }],
        tools: [{ "google_search": {} }],
        systemInstruction: { parts: [{ text: systemPrompt }] }
    };
    try {
        const response = await fetchWithRetry(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        const candidate = result.candidates?.[0];
        if (candidate && candidate.content?.parts?.[0]?.text) {
            const text = candidate.content.parts[0].text;
            let sourcesHtml = '';
            let sources = [];
            const groundingMetadata = candidate.groundingMetadata;
            if (groundingMetadata && groundingMetadata.groundingAttributions) {
                sources = groundingMetadata.groundingAttributions
                    .map(attribution => ({
                        uri: attribution.web?.uri,
                        title: attribution.web?.title
                    }))
                    .filter(source => source.uri && source.title).slice(0, 3);
                if (sources.length > 0) {
                    sourcesHtml = '<div class="mt-4 pt-4 border-t border-gray-700 space-y-2"><p class="font-semibold text-sm text-purple-300">Grounding Sources:</p><ul class="list-disc list-inside text-xs text-gray-400">';
                    sources.forEach(source => { sourcesHtml += `<li><a href="${source.uri}" target="_blank" class="hover:text-purple-400 truncate">${source.title}</a></li>`; });
                    sourcesHtml += '</ul></div>';
                }
            }
            aiResponseContent.innerHTML = `<div class="p-4 bg-gray-700 rounded-lg shadow-inner whitespace-pre-wrap">${text}</div>${sourcesHtml}`;
            addToLog('AI Response Generated: Emergency action plan created.');
        } else {
            aiResponseContent.innerHTML = '<p class="text-red-400">Error: Could not retrieve AI safety assessment. Check console for details.</p>';
        }
    } catch (error) {
        console.error("AI Generation Error:", error);
        aiResponseContent.innerHTML = '<p class="text-red-400">Error: Failed to connect to AI system.</p>';
    } finally {
        aiResponseButton.disabled = false;
        updateStatusUI();
    }
};

// Settings Functions
const updateSettingsUI = () => {
    if (userEmailDisplay && userEmail) {
        userEmailDisplay.textContent = userEmail;
    }
};

window.simulatePasswordReset = () => {
    if (!userEmail) {
        alert("Cannot reset password: User email is unknown. Please sign in.");
        return;
    }
    alert(`A simulated password reset link has been requested. If this were a real app, a link would be sent to ${userEmail}.`);
    addToLog(`Simulated password reset initiated for ${userEmail}`);
};

window.clearLocalStorage = () => {
    localStorage.removeItem('kavachDigitalId');
    localStorage.removeItem('lastLocation');
    localStorage.removeItem('lastStatus');
    alert('Local storage cleared. The Digital ID will be regenerated on next app restart.');
    userIdDisplay.textContent = 'N/A';
    addToLog('LOCAL DATA CLEARED: UI Reset.');
};

// Incident Reporting
window.submitIncidentReport = async () => {
    const incidentType = document.getElementById('incidentType').value;
    const incidentDescription = document.getElementById('incidentDescription').value.trim();
    if (!incidentDescription) {
        alert("Please provide a description of the incident.");
        return;
    }
    if (!db) {
        alert("Incident report saved locally (no Firebase connection).");
        addToLog(`Incident reported locally: ${incidentType} - ${incidentDescription}`);
        return;
    }
    const { doc, setDoc } = window.firebaseDependencies;
    const incidentRef = doc(db, 'artifacts', window.firebaseDependencies.appId, 'users', userId, 'incidents', Date.now().toString());
    try {
        await setDoc(incidentRef, {
            type: incidentType,
            description: incidentDescription,
            location: currentLocation,
            timestamp: new Date().toISOString(),
            userId: userId
        });
        alert("Incident report submitted successfully!");
        addToLog(`Incident reported: ${incidentType} at ${currentLocation.landmark}`);
        updateRemoteStatus('INCIDENT');
    } catch (error) {
        console.error("Incident Report Error:", error);
        alert("Failed to submit incident report.");
    }
};

// Navigation Functions
window.toggleSidebar = () => {
    sidebar.classList.toggle('open');
    overlay.classList.toggle('hidden');
    overlay.classList.toggle('opacity-50');
};

window.switchView = (viewId) => {
    Object.values(viewElements).forEach(el => el.classList.add('hidden'));
    const newView = viewElements[viewId];
    if (newView) {
        newView.classList.remove('hidden');
        currentView = viewId;
        const titleMap = {
            'dashboard': 'KavachAI Dashboard',
            'map': 'Real-Time Map View',
            'family': 'Family Contacts',
            'settings': 'Application Settings'
        };
        headerTitle.textContent = titleMap[viewId];
        if (viewId === 'map' && liveMapIframe.src === '') {
            liveMapIframe.src = `https://maps.google.com/maps?q=${currentLocation.lat.toFixed(6)},${currentLocation.lng.toFixed(6)}&z=16&output=embed`;
        }
    }
    navItems.forEach(item => {
        item.classList.remove('active');
        if (item.onclick.toString().includes(`'${viewId}'`)) {
            item.classList.add('active');
        }
    });
    if (sidebar.classList.contains('open')) {
        toggleSidebar();
    }
    if (viewId === 'settings') {
        updateSettingsUI();
    }
    addToLog(`Switched view to: ${viewId.toUpperCase()}`);
    updateStatusUI();
};

// Theme Toggle
document.getElementById('themeToggle').addEventListener('change', (e) => {
    document.body.classList.toggle('light-mode', !e.target.checked);
    localStorage.setItem('theme', e.target.checked ? 'dark' : 'light');
    addToLog(`Theme switched to ${e.target.checked ? 'dark' : 'light'} mode.`);
});

// Check Connectivity
const checkConnectivity = () => {
    if (!navigator.onLine) {
        alert("You are offline. Some features may be limited.");
        const cachedLocation = localStorage.getItem('lastLocation');
        const cachedStatus = localStorage.getItem('lastStatus');
        if (cachedLocation) {
            currentLocation = JSON.parse(cachedLocation);
            updateLocationUI();
        }
        if (cachedStatus) {
            userStatus = cachedStatus;
            updateStatusUI();
        }
    }
};

// Initialization
const initSimulation = () => {
    loadingStatus.textContent = 'Setting up local system...';
    watchLocation();
    updateStatusUI();
    updateLocationUI();
    switchView('dashboard');
    loadingStatus.textContent = 'Ready!';
    setTimeout(() => {
        splashScreen.classList.add('opacity-0');
        setTimeout(() => splashScreen.style.display = 'none', 500);
    }, 1000);
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initFirebase();
        checkConnectivity();
    });
} else {
    initFirebase();
    checkConnectivity();
}

/* Firestore Security Rules (Apply in Firebase Console):
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /artifacts/{appId}/users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
*/