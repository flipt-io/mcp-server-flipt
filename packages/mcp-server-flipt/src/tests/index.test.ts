import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { server } from '../index';

describe('server', () => {
  it('lists its tools with JSON input schemas over MCP', async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const { tools } = await client.listTools();

    expect(tools.length).toBeGreaterThan(0);
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe('object');
    }
    const getFlag = tools.find(tool => tool.name === 'get_flag');
    expect(getFlag?.inputSchema.required).toEqual(
      expect.arrayContaining(['namespaceKey', 'flagKey'])
    );
    await client.close();
  });
});
