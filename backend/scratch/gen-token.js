const jwt = require('jsonwebtoken');
const JWT_SECRET = 'meiosis-super-secret-dev-key';

const token = jwt.sign({ id: 'test-doctor-id', doctorId: 'test-doctor-id' }, JWT_SECRET);
console.log(token);
