export const API_URL = process.env.API_URL || 'http://localhost:4000';

export const getPublicApiUrl = (
  apiUrl: string,
  configuredPublicApiUrl?: string,
): string => {
  const browserUrl = new URL(configuredPublicApiUrl || apiUrl);
  if (browserUrl.hostname === 'host.docker.internal') {
    browserUrl.hostname = 'localhost';
  }

  return browserUrl.toString().replace(/\/$/, '');
};
