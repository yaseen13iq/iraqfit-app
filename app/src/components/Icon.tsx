// أيقونات آبل الأصلية (SF Symbols) على الآيفون، وأيقونات Ionicons على أندرويد والويب.
// نفس واجهة Ionicons حتى كل الشاشات تتحول بدون تغيير بالاستدعاء.
// الخريطة مقيّدة بأنواع رموز SF Symbols 4 وأقدم، يعني كل رمز موجود فعلاً على iOS 16.4 وأحدث (يتأكد منه tsc).
import React from 'react';
import { Platform, type StyleProp, type TextStyle } from 'react-native';
import { Ionicons as Io } from '@expo/vector-icons';
import { SymbolView } from 'expo-symbols';
import type {
  SFSymbols1_0, SFSymbols1_1, SFSymbols2_0, SFSymbols2_1, SFSymbols2_2, SFSymbols3_0, SFSymbols3_1, SFSymbols3_2, SFSymbols3_3, SFSymbols4_0, SFSymbols4_1, SFSymbols4_2
} from 'sf-symbols-typescript';

type SF = SFSymbols1_0 | SFSymbols1_1 | SFSymbols2_0 | SFSymbols2_1 | SFSymbols2_2 | SFSymbols3_0 | SFSymbols3_1 | SFSymbols3_2 | SFSymbols3_3 | SFSymbols4_0 | SFSymbols4_1 | SFSymbols4_2;
type IoName = React.ComponentProps<typeof Io>['name'];

// الأيقونات اللي ما إلها مقابل دقيق بـ SF (شعارات واتساب وإنستغرام، علامة القراءة المزدوجة) تبقى Ionicons
const SFMAP: Partial<Record<IoName, SF>> = {
  add: 'plus', 'add-circle': 'plus.circle.fill', alarm: 'alarm.fill', 'alarm-outline': 'alarm',
  'alert-circle': 'exclamationmark.circle.fill', 'alert-circle-outline': 'exclamationmark.circle',
  archive: 'archivebox.fill', 'archive-outline': 'archivebox',
  'arrow-back': 'arrow.left', 'arrow-down': 'arrow.down', 'arrow-forward': 'arrow.right', 'arrow-up': 'arrow.up',
  'arrow-undo': 'arrowshape.turn.up.left.fill', 'arrow-undo-outline': 'arrowshape.turn.up.left',
  attach: 'paperclip', 'ban-outline': 'nosign', barbell: 'dumbbell.fill', 'bed-outline': 'bed.double',
  calendar: 'calendar', 'calendar-outline': 'calendar', call: 'phone.fill', 'call-outline': 'phone',
  camera: 'camera.fill', 'camera-reverse': 'arrow.triangle.2.circlepath.camera.fill', card: 'creditcard.fill', cellular: 'cellularbars',
  'chatbox-ellipses-outline': 'ellipsis.bubble', chatbubble: 'bubble.left.fill', 'chatbubble-ellipses': 'ellipsis.bubble.fill',
  'chatbubble-ellipses-outline': 'ellipsis.bubble', 'chatbubble-outline': 'bubble.left',
  checkbox: 'checkmark.square.fill', checkmark: 'checkmark', 'checkmark-circle': 'checkmark.circle.fill',
  'chevron-back': 'chevron.left', 'chevron-down': 'chevron.down', 'chevron-forward': 'chevron.right', 'chevron-up': 'chevron.up',
  clipboard: 'list.clipboard.fill', 'clipboard-outline': 'list.clipboard',
  close: 'xmark', 'close-circle': 'xmark.circle.fill', 'close-circle-outline': 'xmark.circle',
  'cloud-upload-outline': 'icloud.and.arrow.up', 'color-palette': 'paintpalette.fill', 'copy-outline': 'doc.on.doc',
  'create-outline': 'square.and.pencil', document: 'doc.fill', 'document-lock-outline': 'lock.doc', 'document-outline': 'doc',
  'document-text': 'doc.text.fill', 'document-text-outline': 'doc.text', 'download-outline': 'arrow.down.circle',
  'ellipse-outline': 'circle', 'ellipsis-horizontal': 'ellipsis', expand: 'arrow.up.left.and.arrow.down.right',
  'eye-off-outline': 'eye.slash', 'eye-outline': 'eye', 'film-outline': 'film', flag: 'flag.fill', 'flag-outline': 'flag',
  flash: 'bolt.fill', flame: 'flame.fill', moon: 'moon.fill', 'flame-outline': 'flame', 'folder-open': 'folder.fill', 'folder-open-outline': 'folder', 'git-compare-outline': 'arrow.left.arrow.right',
  'globe-outline': 'globe', 'grid-outline': 'square.grid.2x2', 'happy-outline': 'face.smiling', headset: 'headphones',
  heart: 'heart.fill', 'heart-outline': 'heart', home: 'house.fill', hourglass: 'hourglass',
  image: 'photo.fill', 'image-outline': 'photo', images: 'photo.on.rectangle.angled', 'images-outline': 'photo.on.rectangle',
  infinite: 'infinity', 'information-circle': 'info.circle.fill', 'information-circle-outline': 'info.circle',
  'key-outline': 'key', language: 'character.bubble', library: 'books.vertical.fill', link: 'link', 'link-outline': 'link',
  location: 'location.fill', 'lock-closed': 'lock.fill', 'lock-closed-outline': 'lock', 'lock-open-outline': 'lock.open',
  'mail-outline': 'envelope', megaphone: 'megaphone.fill', 'megaphone-outline': 'megaphone',
  mic: 'mic.fill', 'mic-off': 'mic.slash.fill', 'mic-outline': 'mic', 'musical-notes': 'music.note.list', navigate: 'location.north.fill',
  'newspaper-outline': 'newspaper', notifications: 'bell.fill', 'notifications-off': 'bell.slash.fill',
  'notifications-off-outline': 'bell.slash', 'notifications-outline': 'bell', open: 'arrow.up.right.square',
  'paper-plane': 'paperplane.fill', 'paper-plane-outline': 'paperplane', pause: 'pause.fill', pencil: 'pencil', 'pencil-outline': 'pencil',
  people: 'person.2.fill', person: 'person.fill', 'person-add': 'person.badge.plus', 'person-add-outline': 'person.badge.plus',
  'person-circle': 'person.crop.circle.fill', 'person-circle-outline': 'person.crop.circle', 'person-outline': 'person',
  'person-remove-outline': 'person.badge.minus', 'pie-chart': 'chart.pie.fill', pin: 'pin.fill', 'pin-outline': 'pin',
  play: 'play.fill', 'play-back': 'backward.fill', 'play-circle': 'play.circle.fill', 'play-circle-outline': 'play.circle',
  'play-forward': 'forward.fill', radio: 'dot.radiowaves.left.and.right', 'radio-button-off': 'circle', 'radio-button-on': 'largecircle.fill.circle',
  refresh: 'arrow.clockwise', remove: 'minus', 'remove-circle': 'minus.circle.fill', repeat: 'repeat', 'return-down-back': 'arrow.uturn.backward',
  scale: 'scalemass.fill', 'scale-outline': 'scalemass', search: 'magnifyingglass', send: 'paperplane.fill',
  settings: 'gearshape.fill', 'settings-outline': 'gearshape', 'share-outline': 'square.and.arrow.up',
  'shield-checkmark': 'checkmark.shield.fill', 'shield-checkmark-outline': 'checkmark.shield', 'shield-outline': 'shield',
  sparkles: 'sparkles', star: 'star.fill', 'stats-chart': 'chart.bar.fill', 'stop-circle': 'stop.circle.fill', text: 'textformat',
  time: 'clock.fill', 'time-outline': 'clock', today: 'calendar.badge.clock', trash: 'trash.fill', 'trash-outline': 'trash',
  trophy: 'trophy.fill', ribbon: 'rosette', 'trophy-outline': 'trophy', videocam: 'video.fill', 'videocam-off': 'video.slash.fill', 'videocam-outline': 'video',
  'volume-high': 'speaker.wave.3.fill', 'volume-low': 'speaker.wave.1.fill', 'volume-mute': 'speaker.slash.fill',
  walk: 'figure.walk', wifi: 'wifi', 'phone-portrait': 'iphone', globe: 'globe', 'hardware-chip': 'cpu', business: 'building.2', layers: 'square.3.layers.3d'
};

type Props = { name: IoName; size?: number; color?: string; style?: StyleProp<TextStyle>; accessibilityLabel?: string; testID?: string };

export function Ionicons({ name, size = 24, color, style, ...rest }: Props) {
  const sf = Platform.OS === 'ios' ? SFMAP[name] : undefined;
  if (sf) {
    const fb = <Io name={name} size={size} color={color} style={style} />;
    return <SymbolView name={sf} size={size * 0.92} tintColor={color} type="monochrome" weight="medium" resizeMode="scaleAspectFit"
      style={[{ width: size, height: size }, style as any]} fallback={fb} {...rest} />;
  }
  return <Io name={name} size={size} color={color} style={style} {...rest} />;
}
Ionicons.glyphMap = Io.glyphMap;
