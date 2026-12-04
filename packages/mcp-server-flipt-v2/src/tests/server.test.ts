import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { server } from '../index';

const fetchMock = jest.fn();
global.fetch = fetchMock as any;

// Drives the real server through an MCP client, so a dependency set that type-checks but fails
// at runtime (an SDK that needs a newer zod, say) fails here rather than at `node bin/cli.js`.
describe('server', () => {
  const client = new Client({ name: 'test', version: '0' });

  beforeAll(async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('identifies itself', () => {
    expect(client.getServerVersion()?.name).toBe('Flipt v2 MCP Server');
  });

  it('lists its tools with their input schemas', async () => {
    const { tools } = await client.listTools();
    const names = tools.map(tool => tool.name);
    expect(names).toEqual(
      expect.arrayContaining(['list_environments', 'list_flags', 'toggle_flag'])
    );

    const evaluate = tools.find(tool => tool.name === 'evaluate_boolean_flag');
    expect(evaluate?.inputSchema.required).toEqual(['namespaceKey', 'flagKey', 'entityId']);
    expect(evaluate?.inputSchema.properties?.context).toMatchObject({
      type: 'object',
      additionalProperties: { type: 'string' },
    });
  });

  it('calls Flipt with the validated arguments', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ enabled: true })));

    const result = await client.callTool({
      name: 'evaluate_boolean_flag',
      arguments: {
        namespaceKey: 'default',
        flagKey: 'my-flag',
        entityId: 'user-1',
        context: { plan: 'pro' },
      },
    });

    expect(result.isError).toBeUndefined();
    expect(result.content).toEqual([
      { type: 'text', text: JSON.stringify({ enabled: true }, null, 2) },
    ]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url.toString()).toBe('http://localhost:8080/evaluate/v1/boolean');
    expect(JSON.parse(init.body)).toEqual({
      environmentKey: 'default',
      namespaceKey: 'default',
      flagKey: 'my-flag',
      entityId: 'user-1',
      context: { plan: 'pro' },
    });
  });

  it('rejects arguments that do not match the schema without calling Flipt', async () => {
    const result = await client.callTool({
      name: 'evaluate_boolean_flag',
      arguments: { namespaceKey: 'default', flagKey: 'my-flag' },
    });

    expect(result.isError).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
