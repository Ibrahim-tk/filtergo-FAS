import Box from '@mui/material/Box';

/** Stand-in photos from Unsplash: offices and storefronts for accounts, portraits for people. */
const PLACES = [
  'photo-1497366216548-37526070297c',
  'photo-1486406146926-c627a92ad1ab',
  'photo-1497366811353-6870744d04b2',
  'photo-1504384308090-c894fdcc538d',
  'photo-1519389950473-47ba0277781c',
  'photo-1522071820081-009f0129c71c',
  'photo-1556761175-b413da4baf72',
  'photo-1497215842964-222b430dc094',
  'photo-1517502884422-41eaead166d4',
  'photo-1600880292203-757bb62b4baf',
  'photo-1551434678-e076c223a692',
  'photo-1542744173-8e7e53415bb0',
];
const PEOPLE = ['photo-1500648767791-00dcc994a43e', 'photo-1507003211169-0a1dd7228f2d', 'photo-1472099645785-5658abf4ff4e', 'photo-1519085360753-af0119f7cbe7'];

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const url = (id: string, size: number) => `https://images.unsplash.com/${id}?w=${size * 2}&h=${size * 2}&fit=crop&auto=format`;

/** A stand-in portrait URL for a signed-in person (the same name always gets the same face). */
export const personPhoto = (name: string, size = 32) => url(PEOPLE[hash(name) % PEOPLE.length], size);

/** A round photo for an account (or a person): the same name always gets the same picture. */
export function AccountAvatar({ name, size = 20, person = false }: { name: string; size?: number; person?: boolean }) {
  const pool = person ? PEOPLE : PLACES;
  return (
    <Box
      component="img"
      src={url(pool[hash(name) % pool.length], size)}
      alt=""
      aria-hidden
      loading="lazy"
      sx={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, bgcolor: '#EEEEEF', display: 'block' }}
    />
  );
}
