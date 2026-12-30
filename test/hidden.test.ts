import { expect, test } from 'bun:test'
import { filmOf, onePerFilm, type Movie } from '../src/model.ts'

const movie = (id: string, title: string): Movie => ({ id, title, runtime: 100, rating: '', image: null, about: null })

test('special screenings are the same film as the movie itself', () => {
  expect(filmOf("PENDULUM Special Q&A with writer/director Mark Heyman, inspired by his true-life story")).toBe(filmOf('Pendulum'))
  expect(filmOf('The Beekeeper 2 Early Access')).toBe(filmOf('The Beekeeper 2'))
  expect(filmOf('Dune: Part Three')).not.toBe(filmOf('Dune: Part Two'))
})

test('hidden films are listed once, under their plain name', () => {
  const [qa, reality, pendulum] = [movie('1', 'PENDULUM Special Q&A with Mark Heyman'), movie('2', 'Reality'), movie('3', 'Pendulum')]
  expect(onePerFilm([qa, reality, pendulum])).toEqual([pendulum, reality])
})
