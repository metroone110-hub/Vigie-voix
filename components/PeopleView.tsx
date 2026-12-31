'use client';

import React, { useRef, useState } from 'react';
import { Trash2, User, X } from 'lucide-react';
import { compressImageFile } from '@/lib/storage';
import type { KnownPerson } from '@/lib/types';

interface PeopleViewProps {
  people: KnownPerson[];
  onAddPerson: (person: KnownPerson) => void;
  onDeletePerson: (id: string) => void;
}

export default function PeopleView({
  people,
  onAddPerson,
  onDeletePerson,
}: PeopleViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    undefined
  );
  const [error, setError] = useState<string | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function resetForm() {
    setName('');
    setPhotoDataUrl(undefined);
    setError(null);
    setLoadingPhoto(false);
  }

  function closeSheet() {
    resetForm();
    setShowAdd(false);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoadingPhoto(true);
    setError(null);
    try {
      const compressed = await compressImageFile(file, 512, 0.8);
      setPhotoDataUrl(compressed);
    } catch {
      setError('Photo illisible');
    } finally {
      setLoadingPhoto(false);
      e.target.value = '';
    }
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Nom requis');
      return;
    }
    onAddPerson({
      id: `person_${Date.now()}`,
      name: cleanName,
      photoDataUrl,
      createdAt: new Date().toISOString(),
    });
    closeSheet();
  }

  return (
    <section className="w-full max-w-4xl mx-auto px-4 pt-5 pb-24 md:pb-12">
      <div className="flex items-center justify-between gap-3 mb-5">
        <h1 className="text-[28px] font-bold tracking-tight text-[#111111] leading-tight">
          Proches
        </h1>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="h-10 px-4 rounded-lg bg-[#0B3B66] text-white text-[14px] font-medium shrink-0"
        >
          Ajouter
        </button>
      </div>

      {people.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center text-center">
          <p className="text-[17px] font-medium text-[#111111] mb-5">
            Aucun proche
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="h-11 px-5 rounded-lg bg-[#0B3B66] text-white text-[15px] font-medium"
          >
            Ajouter
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
          {people.map((person) => (
            <li
              key={person.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#F3F4F6] flex items-center justify-center shrink-0">
                  {person.photoDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={person.photoDataUrl}
                      alt={person.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User
                      className="w-5 h-5 text-[#6B7280]"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  )}
                </div>
                <span className="text-[16px] font-medium text-[#111111] truncate">
                  {person.name}
                </span>
              </div>
              <button
                type="button"
                aria-label={`Supprimer ${person.name}`}
                onClick={() => onDeletePerson(person.id)}
                className="w-10 h-10 flex items-center justify-center rounded-lg text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#F3F4F6] shrink-0"
              >
                <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.8} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {showAdd && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-person-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4"
          onClick={closeSheet}
        >
          <div
            className="w-full sm:max-w-sm bg-white rounded-t-lg sm:rounded-lg border border-[#E5E7EB] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2
                id="add-person-title"
                className="text-[18px] font-semibold text-[#111111]"
              >
                Nouveau proche
              </h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={closeSheet}
                className="w-9 h-9 flex items-center justify-center rounded-lg text-[#111111] hover:bg-[#F3F4F6]"
              >
                <X className="w-5 h-5" strokeWidth={1.8} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#F3F4F6] flex items-center justify-center shrink-0">
                  {photoDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photoDataUrl}
                      alt="Aperçu"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User
                      className="w-6 h-6 text-[#6B7280]"
                      strokeWidth={1.7}
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleFileChange(e)}
                  />
                  <button
                    type="button"
                    disabled={loadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-10 px-4 rounded-lg border border-[#D1D5DB] bg-white text-[#111111] text-[14px] font-medium"
                  >
                    {loadingPhoto ? 'Chargement…' : 'Choisir photo'}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="person-name-input"
                  className="block text-[14px] font-medium text-[#111111] mb-1.5"
                >
                  Prénom ou nom
                </label>
                <input
                  id="person-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Sophie"
                  autoComplete="off"
                  className="w-full h-11 px-3 rounded-lg border border-[#D1D5DB] text-[15px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0B3B66]"
                />
              </div>

              {error && (
                <p role="alert" className="text-[13px] font-medium text-[#B91C1C]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-lg bg-[#0B3B66] text-white text-[15px] font-medium"
              >
                Enregistrer
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
