// Fork (Conansgithub/orca): the review screen's side-by-side choice, remembered across files and launches.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import { persistMirrored } from '../../../storage/mirrored-storage-keys'

const SPLIT_KEY = 'orca:diffReviewSplit'
let split = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())

void AsyncStorage.getItem(SPLIT_KEY)
  .then((raw) => {
    if (raw === '1' && !split) {
      split = true
      emit()
    }
  })
  .catch(() => {})

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useDiffReviewSplit(): boolean {
  return useSyncExternalStore(subscribe, () => split)
}

export function setDiffReviewSplit(next: boolean): void {
  split = next
  emit()
  void persistMirrored(SPLIT_KEY, next ? '1' : '0').catch(() => {})
}
