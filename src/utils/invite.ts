import { getCategory } from '../data/categories';
import { S } from '../i18n/strings';
import { CategoryId } from '../types';

/** Test linkiyle giden davet metni (ilk paylaşım ve "tekrar gönder" aynı). */
export function inviteMessage(cat: CategoryId, name: string, link: string): string {
  if (cat === 'anonim') return S.shareMsgAnon(link);
  if (cat === 'grup') return S.shareMsgGroup(name, link);
  return S.shareMsg(name, getCategory(cat).emoji, link);
}
