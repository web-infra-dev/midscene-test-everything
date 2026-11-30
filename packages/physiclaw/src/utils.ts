import { InvalidArgumentError } from 'commander';
import { internalIpV4, internalIpV6 } from 'internal-ip';

export function parsePort(value: string) {
  const port = Number(value);
  if (!value.trim() || !Number.isInteger(port) || port < 0 || port > 65535)
    throw new InvalidArgumentError('Port must be between 0 and 65535.');
  return port;
}

export async function getConnectOrigin(serviceUrl: string) {
  const endpoint = new URL(serviceUrl);
  if (endpoint.hostname === '0.0.0.0')
    endpoint.hostname = (await internalIpV4()) ?? '127.0.0.1';
  else if (endpoint.hostname === '[::]')
    endpoint.hostname = `[${(await internalIpV6()) ?? '::1'}]`;
  return endpoint.origin;
}

// Quote for POSIX shells and, on Windows, PowerShell.
export function shellArgument(value: string) {
  if (/^[a-zA-Z0-9_./:=-]+$/.test(value)) return value;
  return `'${value.replaceAll("'", process.platform === 'win32' ? "''" : "'\"'\"'")}'`;
}
