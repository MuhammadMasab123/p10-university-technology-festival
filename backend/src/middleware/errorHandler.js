function notFound(req, res) {
  res.status(404).json({ message: 'Route not found' });
}

function errorHandler(error, req, res, next) {
  if (!error.status || error.status >= 500) console.error(error);
  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern || {})[0] || 'value';
    return res.status(409).json({ message: `${field} already exists` });
  }
  if (error.name === 'ValidationError') {
    return res.status(422).json({ message: error.message });
  }
  if (error.name === 'CastError') return res.status(400).json({ message: 'Invalid identifier' });
  return res.status(error.status || 500).json({ message: error.message || 'Server error' });
}

module.exports = { notFound, errorHandler };
