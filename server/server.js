const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const SURVEYS_DIR = path.join(__dirname, '..', 'surveys');
const RESPONSES_DIR = path.join(__dirname, '..', 'responses');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Get all surveys
app.get('/api/surveys', (req, res) => {
  try {
    const files = fs.readdirSync(SURVEYS_DIR).filter(f => f.endsWith('.json'));
    const surveys = files.map(file => {
      const content = fs.readFileSync(path.join(SURVEYS_DIR, file), 'utf8');
      return JSON.parse(content);
    }).filter(s => s.active !== false);
    res.json(surveys);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load surveys' });
  }
});

// Get single survey by ID
app.get('/api/surveys/:id', (req, res) => {
  try {
    const filePath = path.join(SURVEYS_DIR, `${req.params.id}.json`);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Survey not found' });
    }
    const content = fs.readFileSync(filePath, 'utf8');
    res.json(JSON.parse(content));
  } catch (error) {
    res.status(500).json({ error: 'Failed to load survey' });
  }
});

// Submit survey response
app.post('/api/surveys/:id/responses', (req, res) => {
  try {
    const surveyId = req.params.id;
    const surveyFile = path.join(SURVEYS_DIR, `${surveyId}.json`);
    
    if (!fs.existsSync(surveyFile)) {
      return res.status(404).json({ error: 'Survey not found' });
    }

    const responsesFile = path.join(RESPONSES_DIR, `${surveyId}-responses.json`);
    let responsesData = { surveyId, responses: [] };
    
    if (fs.existsSync(responsesFile)) {
      responsesData = JSON.parse(fs.readFileSync(responsesFile, 'utf8'));
    }

    const newResponse = {
      ...req.body,
      submittedAt: new Date().toISOString(),
      id: Date.now().toString()
    };

    responsesData.responses.push(newResponse);
    fs.writeFileSync(responsesFile, JSON.stringify(responsesData, null, 2));

    res.json({ success: true, id: newResponse.id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to save response' });
  }
});

// Get responses for a survey (admin endpoint)
app.get('/api/surveys/:id/responses', (req, res) => {
  try {
    const surveyId = req.params.id;
    const responsesFile = path.join(RESPONSES_DIR, `${surveyId}-responses.json`);
    
    if (!fs.existsSync(responsesFile)) {
      return res.json({ surveyId, responses: [] });
    }

    const content = fs.readFileSync(responsesFile, 'utf8');
    res.json(JSON.parse(content));
  } catch (error) {
    res.status(500).json({ error: 'Failed to load responses' });
  }
});

// Export responses as JSON download
app.get('/api/surveys/:id/export', (req, res) => {
  try {
    const surveyId = req.params.id;
    const surveyFile = path.join(SURVEYS_DIR, `${surveyId}.json`);
    const responsesFile = path.join(RESPONSES_DIR, `${surveyId}-responses.json`);
    
    const survey = JSON.parse(fs.readFileSync(surveyFile, 'utf8'));
    const responsesData = fs.existsSync(responsesFile) 
      ? JSON.parse(fs.readFileSync(responsesFile, 'utf8'))
      : { surveyId, responses: [] };

    const exportData = {
      surveyName: survey.title,
      exportedAt: new Date().toISOString(),
      totalResponses: responsesData.responses.length,
      responses: responsesData.responses
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${surveyId}-export.json"`);
    res.json(exportData);
  } catch (error) {
    res.status(500).json({ error: 'Failed to export responses' });
  }
});

app.listen(PORT, () => {
  console.log(`Survey server running at http://localhost:${PORT}`);
});
