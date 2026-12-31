/** The table with friends, for whoever may load the whole game. The shell hears of everything that happens there. */
import { friends } from '@/game/app';
import { follow } from './table';

follow(friends);

export { friends };
