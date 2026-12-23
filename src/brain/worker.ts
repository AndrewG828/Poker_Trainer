/** Entry point of both workers. The name says which one this is. */
import { BotsHost, CoachHost } from './host';
import { serve, type Port } from './remote';

serve(self as unknown as Port, self.name === 'bots' ? new BotsHost() : new CoachHost());
