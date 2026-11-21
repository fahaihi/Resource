/** 搜索索引的标题与摘要部分：/Resource/search-lite.json。说明见 lib/search-index.ts。 */
import { searchIndex } from '../lib/search-index';
export const GET = () => searchIndex(false);
