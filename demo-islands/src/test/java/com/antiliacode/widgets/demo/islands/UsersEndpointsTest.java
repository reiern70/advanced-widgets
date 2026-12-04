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
package com.antiliacode.widgets.demo.islands;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.demo.JettyTestCase;
import com.antiliacode.widgets.dynamicdatatable.JsonRowsResource;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * Calls the {@link UsersEndpoints} over HTTP, as the table islands do: rows paged, sorted and
 * filtered, what the users come to, which of some there still are, and what is refused.
 */
class UsersEndpointsTest extends JettyTestCase
{
	private final HttpClient client = HttpClient.newBuilder()
		.cookieHandler(new CookieManager())
		.build();

	@Test
	void answersTheRowsOfAPage() throws Exception
	{
		JSONObject value = value("rows", "{\"first\":25,\"count\":10,\"sort\":null,\"filter\":null}");

		assertEquals(1000, value.getLong("itemCount"));
		JSONArray rows = value.getJSONArray("rows");
		assertEquals(10, rows.length());
		JSONObject row = rows.getJSONObject(0);
		assertEquals(26, row.getLong("number"));
		JSONObject user = row.getJSONObject("data");
		assertEquals(row.getString("key"), String.valueOf(user.getLong("id")));
		for (String property : List.of("firstName", "lastName", "born", "address", "city",
			"country", "countryName", "homePhone", "cellPhone"))
		{
			assertFalse(user.getString(property).isEmpty(), property);
		}
	}

	@Test
	void sortsAndFiltersTheRows() throws Exception
	{
		JSONArray rows = value("rows", "{\"first\":0,\"count\":50,\"sort\":{\"property\":" +
			"\"firstName\",\"ascending\":false},\"filter\":\"rossi\"}").getJSONArray("rows");

		List<String> firstNames = new ArrayList<>();
		for (int i = 0; i < rows.length(); i++)
		{
			JSONObject user = rows.getJSONObject(i).getJSONObject("data");
			assertEquals("Rossi", user.getString("lastName"));
			firstNames.add(user.getString("firstName"));
		}
		assertTrue(firstNames.size() > 1, firstNames.toString());
		List<String> sorted = new ArrayList<>(firstNames);
		sorted.sort((a, b) -> b.compareToIgnoreCase(a));
		assertEquals(sorted, firstNames);
	}

	@Test
	void answersNoRowsBeyondTheLast() throws Exception
	{
		JSONObject value = value("rows", "{\"first\":5000,\"count\":10,\"sort\":null,\"filter\":null}");
		assertEquals(0, value.getJSONArray("rows").length());
		assertEquals(1000, value.getLong("itemCount"));
	}

	@Test
	void refusesRowsThatCannotBeAskedFor() throws Exception
	{
		String tooMany = String.valueOf(JsonRowsResource.MAX_COUNT + 1);
		assertEquals("invalid", refused("rows",
			"{\"first\":0,\"count\":10,\"sort\":{\"property\":\"id\",\"ascending\":true}}"));
		assertEquals("invalid", refused("rows", "{\"first\":0,\"count\":" + tooMany + "}"));
		assertEquals("invalid", refused("rows", "{\"first\":0,\"count\":0}"));
		assertEquals("invalid", refused("rows", "{\"first\":-1,\"count\":10}"));
		assertEquals("invalid", refused("rows", "{\"first\":0,\"count\":10,\"more\":1}"));
	}

	@Test
	void summarizesTheUsers() throws Exception
	{
		JSONObject value = value("users", "");
		assertEquals(1000, value.getLong("users"));
		assertTrue(value.getLong("averageAge") > 18, value.toString());
	}

	@Test
	void tellsWhichUsersThereStillAre() throws Exception
	{
		JSONArray keys = value("existing", "{\"keys\":[\"2\",\"5000\",\"x\",null,\"1\"]}")
			.getJSONArray("keys");
		assertEquals("[\"2\",\"1\"]", keys.toString());

		assertEquals("invalid", refused("existing", "{\"keys\":null}"));
		assertEquals("invalid", refused("existing", new JSONObject().put("keys", new JSONArray(
			new int[JsonRowsResource.MAX_COUNT + 1])).toString()));
	}

	private JSONObject value(String name, String payload) throws Exception
	{
		JSONObject answer = call(name, payload);
		assertTrue(answer.getBoolean("ok"), answer.toString());
		return answer.getJSONObject("value");
	}

	private String refused(String name, String payload) throws Exception
	{
		JSONObject answer = call(name, payload);
		assertFalse(answer.getBoolean("ok"), answer.toString());
		return answer.getJSONObject("error").getString("kind");
	}

	private JSONObject call(String name, String payload) throws IOException, InterruptedException
	{
		HttpResponse<String> response = client.send(HttpRequest.newBuilder(URI.create(
			"http://localhost:" + localPort + "/wicket-islands-call/" + name))
			.header("X-Wicket-Islands", "1")
			.header("Content-Type", "application/json")
			.POST(HttpRequest.BodyPublishers.ofString(payload))
			.build(), HttpResponse.BodyHandlers.ofString());
		assertEquals(200, response.statusCode(), response.body());
		return new JSONObject(response.body());
	}
}
