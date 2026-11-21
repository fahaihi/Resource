/** 搜索索引的正文部分：/Resource/search.json。说明见 lib/search-index.ts。 */
import { searchIndex } from '../lib/search-index';
export const GET = () => searchIndex(true);
