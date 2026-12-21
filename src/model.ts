import { z } from 'zod'

export const games = { dota: 'Dota 2', cs: 'Counter-Strike 2' }
export type Game = keyof typeof games
export const portraits = ['034', '020', '088', '033', '008', '058', '080', '036'].map(code => `/avatars/${code}.webp`)
export const tiers = ['Без ранга', 'Рекрут', 'Страж', 'Рыцарь', 'Герой', 'Легенда', 'Властелин', 'Божество', 'Титан']
export const stars = ['', 'I', 'II', 'III', 'IV', 'V']
export const csRanks = ['Без звания', 'Silver I', 'Silver II', 'Silver III', 'Silver IV', 'Silver Elite', 'Silver Elite Master', 'Gold Nova I', 'Gold Nova II', 'Gold Nova III', 'Gold Nova Master', 'Master Guardian I', 'Master Guardian II', 'Master Guardian Elite', 'Distinguished Master Guardian', 'Legendary Eagle', 'Legendary Eagle Master', 'Supreme Master First Class', 'Global Elite']

export function rankName(game: Game, rank = 0) {
  if (game === 'cs') return csRanks[rank]
  return [tiers[Math.floor(rank / 10)], stars[rank % 10]].filter(Boolean).join(' ')
}

const quantity = z.int().min(0).max(9999999)
const stats = z.object({
  hours: quantity.optional(), matches: quantity.optional(), wins: quantity.optional(),
  ratio: z.number().min(0).max(999).optional(), rating: quantity.optional(),
  rank: quantity.max(85).optional(), achievements: quantity.optional(),
})
const match = z.object({
  game: z.enum(['cs', 'dota']), label: z.string().max(60), win: z.boolean(),
  kills: quantity, deaths: quantity, assists: quantity, seconds: quantity,
  date: z.int().min(0).max(9999999999999), externalId: z.string().regex(/^\d{1,16}$/).optional(),
})
export const steamId = z.string().regex(/^7656119\d{10}$/).refine(value => {
  const account = BigInt(value) - 76561197960265728n
  return account > 0n && account <= 4294967295n
})
export const steamAvatar = z.string().regex(/^https:\/\/avatars(?:\.[a-z0-9-]+)?\.(?:steamstatic\.com|akamaihd\.net)\/[a-f0-9]{40}_full\.jpg$/i)
const profile = z.object({
  id: z.string().max(48), name: z.string().trim().min(1).max(64),
  avatar: z.union([steamAvatar, z.enum(portraits)]), steamId: steamId.optional(),
  status: z.enum(['online', 'offline', 'in-game', 'unknown']), playing: z.string().max(72).optional(),
  demo: z.boolean().optional(), favorite: z.boolean(), updated: z.int().optional(),
  dota: stats, cs: stats.extend({ rank: quantity.max(18).optional() }), recent: z.array(match).max(60),
})
export const librarySchema = z.object({
  accounts: z.array(profile).max(40), selected: z.string().max(48), showDemo: z.boolean(),
  sort: z.enum(['default', 'name', 'status']),
})
export type Profile = z.infer<typeof profile>
export type Library = z.infer<typeof librarySchema>
export type Match = z.infer<typeof match>
export type Statistics = z.infer<typeof stats>

export function statusText(account: Profile) {
  if (account.status === 'online') return 'В сети'
  if (account.status === 'offline') return 'Не в сети'
  if (account.status === 'unknown') return 'Статус скрыт'
  return account.playing ? `В игре: ${account.playing}` : 'В игре'
}

export function demoLibrary(): Library {
  const accounts = ['Nightfall', 'Spectre', 'Akira', 'nocturne', 'Blaze'].map((name, index): Profile => {
    const recent = Array.from({ length: 12 }, (_, position): Match => {
      const offset = position + index * 3
      const dota = offset % 3 !== 1
      return {
        game: dota ? 'dota' : 'cs', label: dota ? ['Juggernaut', 'Invoker', 'Phantom Assassin', 'Shadow Fiend', 'Pudge'][offset % 5] : ['Mirage', 'Dust II', 'Inferno', 'Nuke'][position % 4],
        win: offset % 5 !== 1 && offset % 5 !== 4, kills: (dota ? 12 : 19) + offset % 9, deaths: (dota ? 4 : 16) + offset % 7,
        assists: 8 + offset % 10, seconds: 2292 - offset * 49, date: Date.now() - (34 + offset * 87 + Math.floor(position / 3) * 1120) * 60000,
      }
    })
    return {
      id: `demo-${index}`, demo: true, name, favorite: index === 0, avatar: portraits[index],
      steamId: String(76561198123854762n + BigInt(index) * 23513789n),
      status: (['online', 'in-game', 'online', 'offline', 'offline'] as const)[index], playing: index === 1 ? 'CS2' : undefined,
      dota: { rank: [64, 52, 73, 44, 35][index], rating: [4620, 3370, 5180, 2880, 2160][index], hours: 3842 - 597 * index, matches: 2846 - 459 * index, wins: 1567 - 263 * index, ratio: 3.74 - .32 * index },
      cs: { rank: [15, 18, 12, 10, 16][index], rating: [18430, 23251, 15070, 12621, 20732][index], hours: 1658 + 311 * index, matches: 1234 + 171 * index, wins: 648 + 103 * index, ratio: 1.28 + .06 * index }, recent,
    }
  })
  return { accounts, selected: accounts[0].id, showDemo: true, sort: 'default' }
}
