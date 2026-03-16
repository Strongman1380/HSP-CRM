const fs = require('fs');
const path = require('path');
const { appendResponse, getResponses } = require('../../../lib/sheets');

module.exports = async (req, res) => {
  const { id } = req.query;
  const surveyFile = path.join(process.cwd(), 'surveys', `${id}.json`);

  if (!fs.existsSync(surveyFile)) {
    return res.status(404).json({ error: 'Survey not found' });
  }

  const survey = JSON.parse(fs.readFileSync(surveyFile, 'utf8'));
  const headers = ['id', 'submittedAt', ...survey.questions.map((q) => q.id)];

  try {
    if (req.method === 'POST') {
      const newResponse = {
        id: Date.now().toString(),
        submittedAt: new Date().toISOString(),
        ...req.body,
      };
      await appendResponse(id, headers, newResponse);
      return res.json({ success: true, id: newResponse.id });

    } else if (req.method === 'GET') {
      const responses = await getResponses(id, headers);
      return res.json({ surveyId: id, responses });

    } else {
      return res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to process response' });
  }
};
