import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL?.trim() || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  base: { service: 'turno-2' },
  redact: {
    paths: ['req.headers.authorization', '*.pin', '*.passcode', '*.token'],
    censor: '[REDACTED]',
  },
});
