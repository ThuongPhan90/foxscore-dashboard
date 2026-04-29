# CRITICAL FIX NEEDED

## Rawbackend column mapping is WRONG:
Col 0: Ngày
Col 1: Platform
Col 2: DAU
Col 3: Chênh Lệch (NOT New Users!)
Col 4: New (THIS is New Users)
Col 5: New%
Col 6: Chênh Lệch
Col 7: RU0Unreg
Col 8: RU0Reg
Col 9: Daily RU
Col 10: Daily RU %
Col 11: Chênh Lệch
Col 12-15: TCU, TRU, RR0All, RR0Reg
Col 16: NReg
Col 17: NReg%

## Correct mapping:
- DAU = col 2 ✓
- New Users = col 4 (NOT col 3 which is "Chênh Lệch")
- RU0Unreg = col 7
- RU0Reg = col 8
- Daily RU = col 9
- NReg = col 16 (NOT col 7!)

## Also: H5 and PC platforms exist in data but should be EXCLUDED (only Android/iOS)

## Cost data is CORRECT (FB and TT match perfectly)
