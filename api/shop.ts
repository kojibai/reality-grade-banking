import {handleCounterShopDocument} from '../server/profile-runtime/counter-shop-document.mjs';

export default {fetch(request:Request){return handleCounterShopDocument(request);}};
