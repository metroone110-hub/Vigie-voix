'use client';

import React, { useRef, useState } from 'react';
import { ChevronDown, ImagePlus, Trash2, UserPlus } from 'lucide-react';
import type { KnownPerson } from '@/lib/types';
import { compressImageFileToDataUrl } from '@/lib/storage';
import CameraImage from './CameraImage';

interface KnownPeopleProps {
  people: KnownPerson[];
  onAddPerson: (person: Omit<KnownPerson, 'id' | 'createdAt'>) => void;
  onDeletePerson: (id: string) => void;
}

export default function KnownPeople({
  people,
  onAddPerson,
  onDeletePerson,
}: KnownPeopleProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('Famille');
  const [visualNotes, setVisualNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressImageFileToDataUrl(file, 480, 0.72);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Impossible de charger cette photo.'
      );
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanNotes = visualNotes.trim();

    if (!cleanName) {
      setFormError('Indiquez le prénom ou le nom de la personne.');
      return;
    }
    if (!cleanNotes && !photoDataUrl) {
      setFormError('Ajoutez une courte description visuelle ou une photo de référence.');
      return;
    }

    onAddPerson({
      name: cleanName,
      role: role.trim() || 'Proche',
      visualNotes: cleanNotes || 'Voir la photo de référence enregistrée.',
      photoDataUrl,
    });

    setName('');
    setRole('Famille');
    setVisualNotes('');
    setPhotoDataUrl(undefined);
    setFormError(null);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
          Proches et personnes connues
        </h1>
        <p className="mt-1.5 text-sm text-[#4B5563] max-w-2xl leading-relaxed">
          Enregistrez les membres de votre foyer, vos voisins ou vos livreurs habituels. Lors d’une analyse, l’IA compare l’image de votre caméra à ces repères pour vous dire directement qui est là.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-[#111827]">
            Ajouter une personne
          </h2>

          <div className="space-y-1.5">
            <label
              htmlFor="person-name"
              className="text-xs font-semibold text-[#374151] block"
            >
              Prénom ou nom
            </label>
            <input
              id="person-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex. Marc, Nadia, Livreur…"
              className="w-full h-11 px-3.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:border-[#0F4C81]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="person-role"
              className="text-xs font-semibold text-[#374151] block"
            >
              Lien
            </label>
            <div className="relative">
              <select
                id="person-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full h-11 pl-3.5 pr-10 appearance-none text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:border-[#0F4C81]"
              >
                <option value="Famille">Famille</option>
                <option value="Voisin">Voisin</option>
                <option value="Livreur habituel">Livreur habituel</option>
                <option value="Aide / Employé">Aide ou employé</option>
                <option value="Ami">Ami</option>
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="person-notes"
              className="text-xs font-semibold text-[#374151] block"
            >
              Repères visuels (tenue, taille, véhicule, sac…)
            </label>
            <textarea
              id="person-notes"
              rows={3}
              value={visualNotes}
              onChange={(e) => setVisualNotes(e.target.value)}
              placeholder="Ex. Homme grand avec lunettes, veste bleue, passe souvent le soir avec un chien."
              className="w-full px-3.5 py-2.5 text-sm text-[#111827] bg-white border border-[#D1D5DB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:border-[#0F4C81] resize-none"
            />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#374151] block">
              Photo de référence (facultatif)
            </span>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="sr-only"
            />

            <div className="flex items-center gap-3">
              {photoDataUrl ? (
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#111827] shrink-0">
                  <CameraImage src={photoDataUrl} alt="Portrait ajouté" />
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="h-11 px-4 inline-flex items-center gap-2 text-sm font-medium text-[#374151] bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-xl transition-colors whitespace-nowrap"
              >
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
                <span>{photoDataUrl ? 'Changer la photo' : 'Ajouter une photo'}</span>
              </button>
            </div>
            <p className="text-xs text-[#6B7280]">
              Les photos restent enregistrées localement sur votre téléphone.
            </p>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0C3D68] active:scale-[0.99] rounded-xl transition-all"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>Enregistrer ce proche</span>
          </button>
        </form>

        {/* Directory list */}
        <div className="lg:col-span-7 space-y-3">
          <p className="text-xs font-semibold text-[#6B7280] tabular-nums">
            Répertoire actuel ({people.length})
          </p>

          {people.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E5E7EB] p-8 text-center text-sm text-[#6B7280]">
              Aucun proche enregistré. Ajoutez une personne pour recevoir son prénom dans les annonces vocales.
            </div>
          ) : (
            <ul className="divide-y divide-[#E5E7EB] bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden">
              {people.map((person) => {
                const initials = person.name
                  .split(/\s+/)
                  .map((part) => part[0] ?? '')
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();

                return (
                  <li
                    key={person.id}
                    className="p-4 sm:p-5 flex items-start gap-4"
                  >
                    {person.photoDataUrl ? (
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#111827] shrink-0">
                        <CameraImage
                          src={person.photoDataUrl}
                          alt={`Photo de ${person.name}`}
                        />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#0F4C81] font-bold text-sm flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <h3 className="text-base font-bold text-[#111827]">
                          {person.name}
                        </h3>
                        <span className="text-xs text-[#6B7280]">
                          · {person.role}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#4B5563] leading-relaxed">
                        {person.visualNotes}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeletePerson(person.id)}
                      aria-label={`Supprimer ${person.name}`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
