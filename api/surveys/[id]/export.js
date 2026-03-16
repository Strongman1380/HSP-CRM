const fs = require('fs');
const path = require('path');
const { getResponses } = require('../../../lib/sheets');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id } = req.query;
  const surveyFile = path.join(process.cwd(), 'surveys', `${id}.json`);

  if (!fs.existsSync(surveyFile)) {
    return res.status(404).json({ error: 'Survey not found' });
  }

  try {
    const survey = JSON.parse(fs.readFileSync(surveyFile, 'utf8'));
    const headers = ['id', 'submittedAt', ...survey.questions.map((q) => q.id)];
    const responses = await getResponses(id, headers);

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${id}-export.json"`);
    res.json({
      surveyName: survey.title,
      exportedAt: new Date().toISOString(),
      totalResponses: responses.length,
      responses,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to export responses' });
  }
};
