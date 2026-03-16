const fs = require('fs');
const path = require('path');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const surveysDir = path.join(process.cwd(), 'surveys');
    const files = fs.readdirSync(surveysDir).filter((f) => f.endsWith('.json'));
    const surveys = files
      .map((file) =>
        JSON.parse(fs.readFileSync(path.join(surveysDir, file), 'utf8'))
      )
      .filter((s) => s.active !== false);
    res.json(surveys);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load surveys' });
  }
};
