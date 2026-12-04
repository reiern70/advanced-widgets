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
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import org.eclipse.jetty.ee10.webapp.WebAppContext;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.antiliacode.widgets.demo.HttpSignIn;
import com.antiliacode.widgets.demo.JettyTestCase;
import com.antiliacode.widgets.demo.account.DemosAuthorization;
import com.github.openjson.JSONObject;

/**
 * The {@link UsersEndpoints} answer only the visitors who signed in, as the demos and
 * {@code UsersRowsResource} do, when the demos are not open, as in production: the others are
 * answered 403 by {@link DemosAuthorization}, before the endpoint, whose own authorization says the
 * same.
 */
class UsersEndpointsSignInTest extends JettyTestCase
{
	private final HttpClient client = HttpClient.newHttpClient();

	@Override
	protected void configure(WebAppContext web)
	{
		web.setInitParameter(DemosAuthorization.OPEN_PARAMETER, "false");
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', value = { "rows|{\"first\":0,\"count\":10}", "users|",
			"existing|{\"keys\":[\"1\"]}" })
	void refusesAVisitorWhoDidNotSignIn(String name, String payload) throws Exception
	{
		HttpResponse<String> response = call(name, payload, null);

		assertEquals(403, response.statusCode(), response.body());
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', value = { "rows|{\"first\":0,\"count\":10}", "users|",
			"existing|{\"keys\":[\"1\"]}" })
	void answersAVisitorWhoSignedIn(String name, String payload) throws Exception
	{
		HttpResponse<String> response = call(name, payload, HttpSignIn.cookie(localPort));

		assertEquals(200, response.statusCode(), response.body());
		JSONObject answer = new JSONObject(response.body());
		assertTrue(answer.getBoolean("ok"), answer.toString());
	}

	private HttpResponse<String> call(String name, String payload, String cookie) throws Exception
	{
		HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(
			"http://localhost:" + localPort + "/wicket-islands-call/" + name))
			.header("X-Wicket-Islands", "1")
			.header("Content-Type", "application/json")
			.POST(HttpRequest.BodyPublishers.ofString(payload == null ? "" : payload));
		if (cookie != null)
		{
			request.header("Cookie", cookie);
		}
		return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
	}
}
