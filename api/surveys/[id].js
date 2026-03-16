const fs = require('fs');
const path = require('path');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { id } = req.query;
    const filePath = path.join(process.cwd(), 'surveys', `${id}.json`);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Survey not found' });
    }

    res.json(JSON.parse(fs.readFileSync(filePath, 'utf8')));
  } catch (error) {
    res.status(500).json({ error: 'Failed to load survey' });
  }
};
