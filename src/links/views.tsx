import { type Language, wordsFor } from '../i18n';
import { MessagePage } from '../ui/layout';

/** For a personal link that is wrong or too old. It does not say which. */
export const DeadLinkPage = ({ language }: { language: Language }) => {
  const { deadLink, oldLinkText } = wordsFor(language).messages;
  return <MessagePage title={deadLink} text={oldLinkText} language={language} />;
};
