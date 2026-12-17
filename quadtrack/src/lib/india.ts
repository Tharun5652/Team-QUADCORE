export const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh',
  'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
]
export const STATE_OPTIONS = STATES.map((s) => ({ value: s, label: s }))

export const PIN_RE = /^[1-9][0-9]{5}$/
export const PHONE_RE = /^[6-9][0-9]{9}$/
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const PAPER_TYPES = ['Copier paper', 'Bond paper', 'Cardstock', 'Kraft paper', 'Newsprint', 'Coated art paper', 'Recycled paper', 'Letterhead stock']
export const PAPER_SIZES = ['A4', 'A3', 'A5', 'Letter', 'Legal', 'Tabloid', 'Custom roll']
export const VEHICLES = [
  { value: 'bike', label: 'Bike' },
  { value: 'van', label: 'Van' },
  { value: 'mini_truck', label: 'Mini truck' },
  { value: 'truck', label: 'Truck' },
  { value: 'container_truck', label: 'Container truck' },
]

/** 0–4. Length plus variety; common patterns lose points. */
export function passwordStrength(p: string) {
  let score = 0
  if (p.length >= 8) score++
  if (p.length >= 12) score++
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length
  if (kinds >= 3) score++
  if (kinds === 4) score++
  if (/^(password|qwerty|123456|quadtrack)/i.test(p) || /(.)\1{3,}/.test(p)) score = Math.min(score, 1)
  return score
}
export const STRENGTH_LABEL = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong']
export const passwordOk = (p: string) => p.length >= 8 && passwordStrength(p) >= 2
