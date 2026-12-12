/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.antiliacode.widgets.demo.contacts;

import java.text.Normalizer;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;

import org.apache.wicket.MetaDataKey;
import org.apache.wicket.Session;
import org.apache.wicket.util.io.IClusterable;
import org.apache.wicket.util.lang.Args;

import com.antiliacode.widgets.crud.Versioned;
import com.antiliacode.widgets.crud.Written;

/**
 * The contacts of the example: {@value #SIZE} people, made up at start, always the same ones,
 * shared by every session until one changes them; then that session works on its own copy, so
 * what one visitor adds, edits or deletes nobody else sees. Every contact has a version, which
 * a change must name.
 */
public final class ContactsDatabase implements IClusterable
{
	private static final long serialVersionUID = 1L;

	/** How many contacts a session's copy holds at most. */
	public static final int MAX_CONTACTS = 3000;

	public static final int SIZE = 2500;

	private static final List<String> FIRST_NAMES = List.of("Alba", "Ana", "Bruno", "Carla",
		"Chloé", "Dario", "Elena", "Emma", "Felix", "Greta", "Hannah", "Hugo", "Ines", "Javier",
		"Jonas", "Karin", "Kenji", "Laura", "Lucas", "Lucía", "Marta", "Mateo", "Mia", "Nils",
		"Noah", "Olga", "Oliver", "Pablo", "Paula", "Rosa", "Sara", "Sofía", "Sven", "Tania",
		"Thomas", "Valentina", "Vera", "Walter", "Yuki", "Zoe");

	private static final List<String> LAST_NAMES = List.of("Alvarez", "Becker", "Bianchi",
		"Costa", "Dubois", "Dumont", "Eriksen", "Fernández", "Fontana", "García", "Hansen",
		"Hoffmann", "Ivanova", "Jansen", "Kowalski", "Lindqvist", "López", "Martin", "Moreau",
		"Müller", "Novak", "Okafor", "Pereira", "Petrov", "Quintero", "Ricci", "Rossi",
		"Sánchez", "Schmidt", "Silva", "Smith", "Suzuki", "Tanaka", "Taylor", "Vargas", "Weber",
		"Wilson", "Yilmaz", "Zimmermann");

	/** The countries, by the ISO 3166 code, with some of their cities; the first are bigger. */
	private static final List<List<String>> CITIES = List.of(
		List.of("US", "Austin", "Boston", "Denver", "Seattle"),
		List.of("DE", "Berlin", "Hamburg", "Leipzig", "Munich"),
		List.of("ES", "Barcelona", "Bilbao", "Madrid", "Valencia"),
		List.of("GB", "Bristol", "Edinburgh", "London", "Manchester"),
		List.of("FR", "Lyon", "Nantes", "Paris", "Toulouse"),
		List.of("IT", "Bologna", "Milan", "Rome", "Turin"),
		List.of("BR", "Curitiba", "Recife", "São Paulo"),
		List.of("AR", "Buenos Aires", "Córdoba", "Rosario"),
		List.of("CA", "Halifax", "Montreal", "Toronto"),
		List.of("JP", "Osaka", "Sendai", "Tokyo"),
		List.of("NL", "Amsterdam", "Rotterdam", "Utrecht"),
		List.of("MX", "Guadalajara", "Mexico City", "Monterrey"),
		List.of("PT", "Lisbon", "Porto"),
		List.of("SE", "Gothenburg", "Stockholm"),
		List.of("NO", "Bergen", "Oslo"),
		List.of("CH", "Basel", "Geneva", "Zurich"),
		List.of("AU", "Melbourne", "Sydney"),
		List.of("UY", "Montevideo", "Salto"));

	private static final List<String> DOMAINS = List.of("example.com", "example.org",
		"example.net");

	private static final ContactsDatabase SHARED = new ContactsDatabase(generate());

	private static final MetaDataKey<ContactsDatabase> OWN = new MetaDataKey<>()
	{
		private static final long serialVersionUID = 1L;
	};

	private final Map<Long, Contact> contacts = new LinkedHashMap<>();

	private final Map<Long, Long> versions = new HashMap<>();

	private long lastId;

	private transient List<Contact> all;

	private ContactsDatabase(List<Contact> generated)
	{
		generated.forEach(contact -> contacts.put(contact.getId(), contact));
		lastId = generated.size();
	}

	private ContactsDatabase(ContactsDatabase original)
	{
		synchronized (original)
		{
			original.contacts.forEach((id, contact) -> contacts.put(id, new Contact(contact)));
			versions.putAll(original.versions);
			lastId = original.lastId;
		}
	}

	/**
	 * @return the session's own contacts if it changed some, else the shared ones
	 */
	public static ContactsDatabase current()
	{
		ContactsDatabase own = Session.exists() ? Session.get().getMetaData(OWN) : null;
		return own != null ? own : SHARED;
	}

	/**
	 * @return the contacts of the sessions that changed none
	 */
	static ContactsDatabase shared()
	{
		return SHARED;
	}

	/**
	 * @return the session's own contacts, copied from the shared ones the first time
	 */
	public static ContactsDatabase own()
	{
		Session session = Session.get();
		synchronized (session)
		{
			ContactsDatabase own = session.getMetaData(OWN);
			if (own == null)
			{
				own = new ContactsDatabase(SHARED);
				session.bind();
				session.setMetaData(OWN, own);
			}
			return own;
		}
	}

	/**
	 * @return the contacts, in the order they were added; the list does not change
	 */
	public synchronized List<Contact> all()
	{
		if (all == null)
		{
			all = List.copyOf(contacts.values());
		}
		return all;
	}

	/**
	 * @return how many contacts there are
	 */
	public synchronized int size()
	{
		return contacts.size();
	}

	/**
	 * @param id
	 *            an id
	 * @return the contact with the id, or {@code null}
	 */
	public synchronized Contact get(long id)
	{
		return contacts.get(id);
	}

	/**
	 * @param id
	 *            an id
	 * @return the contact with the id at its version, or {@code null}
	 */
	public synchronized Versioned<Contact> find(long id)
	{
		Contact contact = contacts.get(id);
		return contact == null ? null : new Versioned<>(contact, versions.getOrDefault(id, 0L));
	}

	/**
	 * Adds a copy of the contact, with a new id.
	 *
	 * @param contact
	 *            a contact without an id
	 * @return the new id, or {@code null} when there are {@value #MAX_CONTACTS} contacts already
	 */
	public synchronized Long insert(Contact contact)
	{
		Args.notNull(contact, "contact");
		if (contact.getId() != null)
		{
			throw new IllegalArgumentException("The contact " + contact.getId() + " is saved");
		}
		if (contacts.size() >= MAX_CONTACTS)
		{
			return null;
		}
		Contact added = new Contact(contact);
		added.setId(++lastId);
		contacts.put(added.getId(), added);
		all = null;
		return added.getId();
	}

	/**
	 * Replaces the contact with a copy of the given one, if it is still at the version.
	 *
	 * @param contact
	 *            a saved contact
	 * @param version
	 *            the version that was read
	 * @return whether it was replaced
	 */
	public synchronized boolean update(Contact contact, long version)
	{
		Long id = contact.getId();
		if (id == null || !contacts.containsKey(id) || versions.getOrDefault(id, 0L) != version)
		{
			return false;
		}
		contacts.put(id, new Contact(contact));
		versions.put(id, version + 1);
		all = null;
		return true;
	}

	/**
	 * @param id
	 *            an id
	 * @param version
	 *            the version that was read
	 * @return whether the contact was deleted, had changed or was gone already
	 */
	public synchronized Written delete(long id, long version)
	{
		if (!contacts.containsKey(id))
		{
			return Written.GONE;
		}
		if (versions.getOrDefault(id, 0L) != version)
		{
			return Written.CHANGED;
		}
		contacts.remove(id);
		versions.remove(id);
		all = null;
		return Written.DONE;
	}

	private static List<Contact> generate()
	{
		Random random = new Random(27);
		Profession[] professions = Profession.values();
		List<Contact> contacts = new ArrayList<>(SIZE);
		for (int id = 1; id <= SIZE; id++)
		{
			String firstName = FIRST_NAMES.get(random.nextInt(FIRST_NAMES.size()));
			String lastName = LAST_NAMES.get(random.nextInt(LAST_NAMES.size()));
			// the first countries have more people: the lower of two draws
			List<String> cities = CITIES.get(Math.min(random.nextInt(CITIES.size()),
				random.nextInt(CITIES.size())));
			String city = cities.get(1 + random.nextInt(cities.size() - 1));
			LocalDate birthDate = LocalDate.of(1955, 1, 1)
				.plusDays(random.nextInt(365 * 50));
			Profession profession = professions[random.nextInt(professions.length)];
			String email = ascii(firstName) + "." + ascii(lastName) + id + "@" +
				DOMAINS.get(random.nextInt(DOMAINS.size()));
			String phone = String.format(Locale.ROOT, "+%d %03d %04d", 1 + random.nextInt(98),
				random.nextInt(1000), random.nextInt(10000));
			contacts.add(new Contact((long)id, firstName, lastName, email, phone, city,
				cities.get(0), birthDate, profession));
		}
		return List.copyOf(contacts);
	}

	/**
	 * @return the name in lower case without accents, for an email address
	 */
	private static String ascii(String name)
	{
		return Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
			.toLowerCase(Locale.ROOT);
	}
}
