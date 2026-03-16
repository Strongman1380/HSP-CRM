const API_BASE = '';

const state = {
  surveys: [],
  currentSurvey: null
};

// DOM Elements
const surveyListSection = document.getElementById('survey-list');
const surveysContainer = document.getElementById('surveys-container');
const surveyFormSection = document.getElementById('survey-form');
const formContainer = document.getElementById('form-container');
const thankYouSection = document.getElementById('thank-you');
const backBtn = document.getElementById('back-btn');
// Initialize
async function init() {
  await loadSurveys();
  setupEventListeners();

  // Check for direct survey link (?survey=survey-id)
  const params = new URLSearchParams(window.location.search);
  const directSurveyId = params.get('survey');
  if (directSurveyId) {
    await openSurvey(directSurveyId);
  }
}

// Load all surveys
async function loadSurveys() {
  try {
    const response = await fetch(`${API_BASE}/api/surveys`);
    state.surveys = await response.json();
    renderSurveyList();
  } catch (error) {
    surveysContainer.innerHTML = `
      <div class="error">
        <p>Failed to load surveys. Please try again later.</p>
      </div>
    `;
  }
}

// Render survey list
function renderSurveyList() {
  if (state.surveys.length === 0) {
    surveysContainer.innerHTML = '<p class="loading">No surveys available at this time.</p>';
    return;
  }

  surveysContainer.innerHTML = state.surveys.map(survey => `
    <div class="survey-card" data-survey-id="${survey.id}">
      <h3>${escapeHtml(survey.title)}</h3>
      <p>${escapeHtml(survey.description)}</p>
      <div class="meta">
        <span>📋 ${survey.questions.length} questions</span>
        ${survey.createdAt ? `<span>📅 Created ${formatDate(survey.createdAt)}</span>` : ''}
      </div>
      <button class="primary-btn" onclick="openSurvey('${survey.id}')">Take Survey</button>
    </div>
  `).join('');
}

// Open survey form
async function openSurvey(surveyId) {
  try {
    const response = await fetch(`${API_BASE}/api/surveys/${surveyId}`);
    if (!response.ok) {
      throw new Error('Survey not found');
    }
    state.currentSurvey = await response.json();
    renderSurveyForm(state.currentSurvey);
    showSection('survey-form');
    // Update URL so this page is directly shareable
    history.pushState({}, '', `?survey=${surveyId}`);
  } catch (error) {
    alert('Failed to load survey. Please try again.');
    console.error(error);
  }
}

// Render survey form
function renderSurveyForm(survey) {
  formContainer.innerHTML = `
    <div class="form-header">
      <h2>${escapeHtml(survey.title)}</h2>
      <p>${escapeHtml(survey.description)}</p>
    </div>
    <form id="survey-form-element" novalidate>
      ${survey.questions.map(question => renderQuestion(question)).join('')}
      <button type="submit" class="primary-btn submit-btn">Submit Response</button>
    </form>
  `;

  // Add form submit handler
  document.getElementById('survey-form-element').addEventListener('submit', handleFormSubmit);
}

// Render individual question
function renderQuestion(question) {
  const requiredMark = question.required ? '<span class="required">*</span>' : '';
  
  switch (question.type) {
    case 'text':
    case 'email':
    case 'number':
      return `
        <div class="form-group" data-question-id="${question.id}">
          <label for="${question.id}">
            ${escapeHtml(question.label)} ${requiredMark}
          </label>
          <input 
            type="${question.type}" 
            id="${question.id}" 
            name="${question.id}"
            ${question.required ? 'required' : ''}
          >
        </div>
      `;

    case 'textarea':
      return `
        <div class="form-group" data-question-id="${question.id}">
          <label for="${question.id}">
            ${escapeHtml(question.label)} ${requiredMark}
          </label>
          <textarea 
            id="${question.id}" 
            name="${question.id}"
            ${question.required ? 'required' : ''}
          ></textarea>
        </div>
      `;

    case 'radio':
      return `
        <div class="form-group" data-question-id="${question.id}">
          <label>${escapeHtml(question.label)} ${requiredMark}</label>
          <div class="options-group">
            ${question.options.map((option, index) => `
              <label>
                <input 
                  type="radio" 
                  name="${question.id}" 
                  value="${escapeHtml(option)}"
                  ${question.required ? 'required' : ''}
                >
                ${escapeHtml(option)}
              </label>
            `).join('')}
          </div>
        </div>
      `;

    case 'checkbox':
      return `
        <div class="form-group" data-question-id="${question.id}">
          <label>${escapeHtml(question.label)} ${requiredMark}</label>
          <div class="options-group">
            ${question.options.map((option, index) => `
              <label>
                <input 
                  type="checkbox" 
                  name="${question.id}" 
                  value="${escapeHtml(option)}"
                >
                ${escapeHtml(option)}
              </label>
            `).join('')}
          </div>
        </div>
      `;

    default:
      return '';
  }
}

// Handle form submission
async function handleFormSubmit(e) {
  e.preventDefault();
  
  const form = e.target;
  const formData = new FormData(form);
  const responseData = {};
  let isValid = true;

  // Clear previous errors
  form.querySelectorAll('.form-group.error').forEach(el => el.classList.remove('error'));
  form.querySelectorAll('.error-message').forEach(el => el.remove());

  // Process each question
  state.currentSurvey.questions.forEach(question => {
    if (question.type === 'checkbox') {
      // Collect all checked values
      const values = formData.getAll(question.id);
      if (question.required && values.length === 0) {
        markFieldError(question.id, 'This field is required');
        isValid = false;
      }
      responseData[question.id] = values;
    } else {
      const value = formData.get(question.id);
      if (question.required && (!value || value.trim() === '')) {
        markFieldError(question.id, 'This field is required');
        isValid = false;
      }
      responseData[question.id] = question.type === 'number' && value ? parseFloat(value) : value;
    }
  });

  if (!isValid) {
    return;
  }

  // Submit to server
  const submitBtn = form.querySelector('.submit-btn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting...';

  try {
    const response = await fetch(`${API_BASE}/api/surveys/${state.currentSurvey.id}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(responseData)
    });

    if (!response.ok) {
      throw new Error('Failed to submit response');
    }

    // Show thank you with survey name
    document.getElementById('thank-you-survey-name').textContent =
      `"${state.currentSurvey.title}" — completed`;
    showSection('thank-you');
    history.pushState({}, '', window.location.pathname);

    // Send admin notification (non-blocking)
    sendAdminNotification(responseData).catch(() => {});

  } catch (error) {
    console.error(error);
    alert('Failed to submit response. Please try again.');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Response';
  }
}

// Mark field with error
function markFieldError(questionId, message) {
  const formGroup = document.querySelector(`[data-question-id="${questionId}"]`);
  if (formGroup) {
    formGroup.classList.add('error');
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.textContent = message;
    formGroup.appendChild(errorDiv);
  }
}

// Send admin notification email when a survey is completed
async function sendAdminNotification(responseData) {
  await fetch(`${API_BASE}/api/notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      surveyId: state.currentSurvey.id,
      surveyTitle: state.currentSurvey.title,
      submittedAt: new Date().toISOString(),
      response: responseData
    })
  });
}

// Show section
function showSection(sectionName) {
  surveyListSection.classList.add('hidden');
  surveyFormSection.classList.add('hidden');
  thankYouSection.classList.add('hidden');

  switch (sectionName) {
    case 'survey-list':
      surveyListSection.classList.remove('hidden');
      break;
    case 'survey-form':
      surveyFormSection.classList.remove('hidden');
      break;
    case 'thank-you':
      thankYouSection.classList.remove('hidden');
      break;
  }
}

// Setup event listeners
function setupEventListeners() {
  backBtn.addEventListener('click', () => {
    state.currentSurvey = null;
    history.pushState({}, '', window.location.pathname);
    showSection('survey-list');
  });
}

// Utility: Escape HTML
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Utility: Format date
function formatDate(dateString) {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  });
}

// Make openSurvey available globally
window.openSurvey = openSurvey;

// Initialize app
init();
