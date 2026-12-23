import { GlobalRegistrator } from '@happy-dom/global-registrator';

/** Gives a test file a page to work with. */
if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
